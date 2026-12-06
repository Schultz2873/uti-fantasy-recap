import { bootstrapApplication } from '@angular/platform-browser';
import { pages } from './generated/pages';

interface PageScript {
  src?: string;
  code?: string;
  type?: string;
  integrity?: string;
  crossOrigin?: string;
  placement?: 'before-content';
}

function loadScript(entry: PageScript): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    if (entry.type) script.type = entry.type;
    if (entry.integrity) script.integrity = entry.integrity;
    if (entry.crossOrigin !== undefined) script.crossOrigin = entry.crossOrigin;

    if (entry.src || entry.type === 'module') {
      script.addEventListener('load', () => resolve(), { once: true });
      script.addEventListener('error', () => reject(Error(`Could not load ${entry.src ?? 'inline module'}`)), { once: true });
    }
    if (entry.src) script.src = entry.src;
    else script.textContent = entry.code ?? '';

    const host = document.querySelector('uti-page');
    if (entry.placement === 'before-content' && host) host.before(script);
    else document.body.append(script);
    if (!entry.src && entry.type !== 'module') resolve();
  });
}

async function loadScripts(scripts: readonly PageScript[]) {
  for (const script of scripts) {
    try {
      await loadScript(script);
    } catch (error) {
      console.error(error);
    }
  }
}

async function start() {
  const host = document.querySelector<HTMLElement>('uti-page');
  const key = host?.dataset['page'];
  const page = key && Object.hasOwn(pages, key) ? pages[key as keyof typeof pages] : undefined;
  if (!host || !page) throw Error('Page configuration is missing');

  // The recap component reads its data during construction. The other pages
  // need Angular to render their existing IDs before their scripts initialize.
  await loadScripts(page.beforeRender);
  const component = await page.component();
  await bootstrapApplication(component);
  await loadScripts(page.scripts);

  // Angular creates the content after the browser's initial fragment lookup.
  if (location.hash) {
    const fragment = new URL(location.href).hash.slice(1);
    let id = fragment;
    try { id = decodeURIComponent(fragment); } catch { /* Keep a literal fragment. */ }
    document.getElementById(id)?.scrollIntoView();
  }
}

void start().catch(error => {
  console.error(error);
  const host = document.querySelector('uti-page');
  if (host) host.textContent = 'This page could not start. Refresh to try again.';
});
