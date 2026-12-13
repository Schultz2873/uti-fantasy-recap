import { createComponent } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { bootstrapApplication, createApplication } from '@angular/platform-browser';
import { pages } from './generated/pages';
import { SiteHeader } from './shared/site-header/site-header';

interface PageScript {
  src?: string;
  code?: string;
  type?: string;
  integrity?: string;
  crossOrigin?: string;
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

    document.body.append(script);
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
  const headerHost = document.querySelector<HTMLElement>('uti-site-header');
  const key = host?.dataset['page'];
  const page = key && Object.hasOwn(pages, key) ? pages[key as keyof typeof pages] : undefined;
  if (host && !page) throw Error('Page configuration is missing');
  const routed = key === 'index' || key === 'team';
  if (page && !routed) await loadScripts(page.beforeRender);
  const config = { providers: [provideHttpClient()] };
  const app = routed
    ? await (await import('./team-profile-routing')).bootstrapProfiles(key, config, loadScripts)
    : page ? await bootstrapApplication(await page.component(), config) : await createApplication();
  if (headerHost) {
    const header = createComponent(SiteHeader, { environmentInjector: app.injector, hostElement: headerHost });
    header.setInput('siteRoot', new URL('./', import.meta.url));
    app.attachView(header.hostView);
  }
  const poolPreview = document.querySelector('[data-home-run-champion-preview]');
  if (poolPreview) {
    const { HomeRunChampion } = await import('./pages/home-run-pool/home-run-champion');
    const champion = createComponent(HomeRunChampion, { environmentInjector: app.injector, hostElement: poolPreview });
    app.attachView(champion.hostView);
  }
  if (page && !routed) await loadScripts(page.scripts);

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
