import { spawnSync } from 'node:child_process';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseFragment, serialize, serializeOuter } from 'parse5';

const root = fileURLToPath(new URL('../..', import.meta.url));
const sourcePages = join(root, 'src/pages');
const generated = join(root, 'src/generated');
const output = join(root, 'dist/uti-fantasy-baseball/browser');
// Only these tooling modules are also used in the browser.
const sharedBrowserModules = [
  'player-values/dynasty-outlook.mjs',
  'player-values/player-stat-model.mjs',
  'fantrax/fantrax-player-scores.mjs',
  'rankings/fantraxhq-rankings.mjs',
];
const entryPoints = [
  'index.html', 'recaps.html', 'team.html', 'uti-intelligence.html',
  'record-book.html', 'league-contract.html', 'draft-night.html', 'robot-locker.html',
  'tools/home-run-pool.html', 'tools/mlb-top-100.html', 'tools/uti-trade-analyzer.html',
];

const pageComponents = {
  index: {
    component: "import('../pages/home/home-page').then(module => module.HomePage)",
    preload: /^(?:data\/(?:fantasy-owners|team-logos|weekly-team-stats|recaps|prize-money|draft-order|homerun-pool)|scripts\/league-analytics)\.js/,
  },
  'draft-night': {
    component: "import('../pages/draft-night/draft-night-page').then(module => module.DraftNightPage)",
    sections: {
      'draft-spotlight': '.stage',
      'draft-available-players': '.available-panel',
      'draft-board': '.board-panel',
      'draft-recent-picks': '.recent-panel',
      'draft-commissioner': '.commissioner',
    },
  },
  'robot-locker': {
    component: "import('../pages/robot-locker/robot-locker-page').then(module => module.RobotLockerPage)",
    preload: /^data\//,
  },
  recaps: {
    component: "import('../pages/recaps/recaps-page').then(module => module.RecapsPage)",
    preload: /^data\/recaps\.js/,
  },
  'league-contract': {
    component: "import('../pages/league-contract/league-contract-page').then(module => module.LeagueContractPage)",
  },
  'record-book': {
    component: "import('../pages/record-book/record-book-page').then(module => module.RecordBookPage)",
    preload: /^data\/(?:team-logos|all-stars)\.js/,
  },
  'uti-trade-analyzer': {
    component: "import('../pages/uti-trade-analyzer/trade-analyzer-page').then(module => module.TradeAnalyzerPage)",
    sections: {},
    preload: /^(?:\.\.\/data\/(?:fantasy-owners|rosters)|players-data)\.js/,
  },
  'mlb-top-100': {
    component: "import('../pages/mlb-top-100/mlb-top-100-page').then(module => module.MlbTop100Page)",
    preload: /^(?:\.\.\/data\/(?:fantasy-owners|team-logos)|players-data)\.js/,
  },
  'home-run-pool': {
    component: "import('../pages/home-run-pool/home-run-pool-page').then(module => module.HomeRunPoolPage)",
    preload: /^\.\.\/data\/(?:team-logos|homerun-pool)\.js/,
  },
};

function parts(document) {
  const html = document.childNodes.find(node => node.tagName === 'html');
  return {
    head: html.childNodes.find(node => node.tagName === 'head'),
    body: html.childNodes.find(node => node.tagName === 'body'),
  };
}

function attribute(node, name) {
  return node.attrs?.find(entry => entry.name === name)?.value;
}

function extractScripts(node, scripts) {
  node.childNodes = node.childNodes.filter(child => {
    if (child.tagName === 'script') {
      const type = attribute(child, 'type');
      if (type && type !== 'module' && type !== 'text/javascript') return true;
      const src = attribute(child, 'src');
      const sharedHeader = /(?:^|\/)site-header\.js(?:\?|$)/.test(src ?? '');
      scripts.push({
        src,
        code: src ? undefined : child.childNodes.map(text => text.value).join(''),
        type,
        integrity: attribute(child, 'integrity'),
        crossOrigin: attribute(child, 'crossorigin'),
        placement: sharedHeader ? 'before-content' : undefined,
        deferred: attribute(child, 'defer') !== undefined || type === 'module',
      });
      return false;
    }
    if (child.childNodes) extractScripts(child, scripts);
    return true;
  });
}

function append(node, html) {
  const fragment = parseFragment(node, html);
  for (const child of fragment.childNodes) {
    child.parentNode = node;
    node.childNodes.push(child);
  }
}

function sectionHosts(node, selector) {
  const key = selector.slice(1);
  const matches = selector.startsWith('#')
    ? attribute(node, 'id') === key
    : attribute(node, 'class')?.split(/\s+/).includes(key);
  return [
    ...(matches ? [node] : []),
    ...(node.childNodes ?? []).flatMap(child => sectionHosts(child, selector)),
  ];
}

async function extractComponentTemplates(body, sections) {
  for (const [name, selector] of Object.entries(sections)) {
    const matches = sectionHosts(body, selector);
    if (matches.length !== 1) throw Error(`Expected one host for ${name} at ${selector}, found ${matches.length}`);
    const [host] = matches;
    await writeFile(join(generated, `${name}.html`), `<ng-container ngNonBindable>${serialize(host)}</ng-container>\n`);
    host.attrs.push({ name: `uti-${name}`, value: '' });
    host.childNodes = [];
  }
}

async function preparePages() {
  await mkdir(generated, { recursive: true });
  const pages = [];
  const definitions = [];
  for (const filename of entryPoints) {
    const id = posix.basename(filename, '.html');
    const feature = id === 'index' ? 'home' : id;
    const document = parse(await readFile(join(sourcePages, feature, `${feature}.document.html`), 'utf8'));
    const { head, body } = parts(document);
    const scripts = [];
    extractScripts(head, scripts);
    extractScripts(body, scripts);
    const page = pageComponents[id];
    const component = page?.component ?? `import('./${id}').then(module => module.Page)`;
    const beforeRender = scripts.filter(script => page?.preload?.test(script.src ?? ''));
    if (!page || page.sections) {
      if (page?.sections) await extractComponentTemplates(body, page.sections);
      await writeFile(join(generated, `${id}.html`),
        `<div class="uti-page-content"${page ? '' : ' ngNonBindable'}>\n${serialize(body)}\n</div>\n`);
      if (!page) await writeFile(join(generated, `${id}.ts`), `import { Component } from '@angular/core';

@Component({
  selector: 'uti-page',
  standalone: true,
  templateUrl: './${id}.html',
  preserveWhitespaces: true,
})
export class Page {}
`);
    }

    const afterRender = scripts
      .filter(script => !beforeRender.includes(script))
      .sort((a, b) => {
        // The header used to start its ticker on DOMContentLoaded, after the page scripts.
        const order = script => script.placement === 'before-content' ? 2 : Number(script.deferred);
        return order(a) - order(b);
      });
    const serializeScripts = entries => JSON.stringify(entries.map(({ deferred, ...script }) => script));
    definitions.push(`  ${JSON.stringify(id)}: {
    component: () => ${component},
    beforeRender: ${serializeScripts(beforeRender)},
    scripts: ${serializeScripts(afterRender)},
  }`);

    body.childNodes = [];
    append(body, `<uti-page data-page="${id}"></uti-page>`);
    pages.push({ filename, document, head, body });
  }
  await writeFile(join(generated, 'pages.ts'), `export const pages = {\n${definitions.join(',\n')}\n} as const;\n`);
  return pages;
}

async function publish(pages) {
  const { head, body } = parts(parse(await readFile(join(output, 'index.html'), 'utf8')));
  const links = head.childNodes.filter(node => node.tagName === 'link' || node.tagName === 'style');
  const scripts = body.childNodes.filter(node => node.tagName === 'script');
  if (!scripts.length) throw Error('Angular build produced no browser scripts');

  await Promise.all(sharedBrowserModules.map(async name => {
    const target = join(output, 'scripts', name);
    await mkdir(join(output, 'scripts', posix.dirname(name)), { recursive: true });
    await copyFile(join(root, 'scripts', name), target);
    // Preserve the published module URLs while old clients still reference them.
    await writeFile(join(output, 'scripts', posix.basename(name)), `export * from './${name}';\n`);
  }));

  for (const page of pages) {
    const prefix = posix.relative(posix.dirname(page.filename), '.');
    for (const resource of [...links, ...scripts]) {
      const copy = parseFragment(serializeOuter(resource)).childNodes[0];
      for (const attr of copy.attrs) {
        if (prefix && ['href', 'src'].includes(attr.name) && !/^(?:[a-z]+:|\/)/i.test(attr.value)) {
          attr.value = `${prefix}/${attr.value}`;
        }
      }
      append(copy.tagName === 'script' ? page.body : page.head, serializeOuter(copy));
    }
    await writeFile(join(output, page.filename), serialize(page.document));
  }
}

const pages = await preparePages();
const build = spawnSync(process.execPath, [
  join(root, 'node_modules/@angular/cli/bin/ng.js'), 'build', ...process.argv.slice(2),
], { cwd: root, stdio: 'inherit' });
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);
await publish(pages);
console.log(`Built ${pages.length} Angular pages and the static archive in ${output}`);
