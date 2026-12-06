import { spawnSync } from 'node:child_process';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, parseFragment, serialize, serializeOuter } from 'parse5';

const root = fileURLToPath(new URL('..', import.meta.url));
const generated = join(root, 'src/generated');
const output = join(root, 'dist/uti-fantasy-baseball/browser');
const entryPoints = [
  'index.html', 'recaps.html', 'team.html', 'uti-intelligence.html',
  'record-book.html', 'league-contract.html', 'draft-night.html', 'robot-locker.html',
  'tools/home-run-pool.html', 'tools/mlb-top-100.html', 'tools/uti-trade-analyzer.html',
];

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

async function preparePages() {
  await mkdir(generated, { recursive: true });
  const pages = [];
  const definitions = [];
  for (const filename of entryPoints) {
    const id = posix.basename(filename, '.html');
    const document = parse(await readFile(join(root, filename), 'utf8'));
    const { head, body } = parts(document);
    const scripts = [];
    extractScripts(head, scripts);
    extractScripts(body, scripts);
    const beforeRender = [];
    let component = `import('./${id}').then(module => module.Page)`;

    if (id === 'recaps') {
      component = "import('../recaps-page').then(module => module.RecapsPage)";
      beforeRender.push(...scripts.filter(script => script.src?.startsWith('data/recaps.js')));
    } else {
      await writeFile(join(generated, `${id}.html`),
        `<div class="uti-page-content" ngNonBindable>\n${serialize(body)}\n</div>\n`);
      await writeFile(join(generated, `${id}.ts`), `import { Component } from '@angular/core';

@Component({
  selector: 'uti-page',
  templateUrl: './${id}.html',
  preserveWhitespaces: true,
})
export class Page {}
`);
    }

    const afterRender = scripts
      .filter(script => !beforeRender.includes(script) && (id !== 'recaps' || !script.src?.startsWith('scripts/recaps-page.js')))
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

  const archiveFolders = (await readdir(root, { withFileTypes: true }))
    .filter(entry => entry.isDirectory() && /^\d{4}$/.test(entry.name))
    .map(entry => entry.name);
  const publicEntries = [
    ...archiveFolders, 'assets', 'data', 'exports', 'images', 'mockups', 'scripts',
    'styles', 'tools', 'CNAME', 'history.html',
  ];
  await Promise.all(publicEntries.map(entry => cp(join(root, entry), join(output, entry), {
    recursive: true,
    filter: source => source !== fileURLToPath(import.meta.url) && !/\.test\.[cm]?js$/.test(source),
  })));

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
