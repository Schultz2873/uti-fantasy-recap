import { APP_BASE_HREF } from '@angular/common';
import { ApplicationConfig, Component } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, RouterOutlet, withEnabledBlockingInitialNavigation, withInMemoryScrolling } from '@angular/router';
import { pages } from './generated/pages';

type ProfilePage = 'index' | 'team';

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
class ProfileOutlet {}

export function bootstrapProfiles(
  initial: ProfilePage,
  config: ApplicationConfig,
  loadScripts: (scripts: readonly { src?: string; code?: string; type?: string }[]) => Promise<void>,
) {
  const prepared = new Map<ProfilePage, Promise<void>>();
  const root = new URL('./', import.meta.url);
  const prepare = (key: ProfilePage) => {
    const existing = prepared.get(key);
    if (existing) return existing;
    const page = pages[key];
    const ready = (async () => {
      if (key !== initial) {
        for (const href of page.pageStyles) {
          const url = new URL(href, root).href;
          if ([...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].some(link => link.href === url)) continue;
          await new Promise<void>(resolve => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = url;
            link.onload = link.onerror = () => resolve();
            document.head.append(link);
          });
        }
      }
      await loadScripts(page.beforeRender);
      void loadScripts(page.scripts);
    })();
    prepared.set(key, ready);
    return ready;
  };
  const home = async () => {
    await prepare('index');
    return pages.index.component();
  };

  return bootstrapApplication(ProfileOutlet, {
    providers: [...config.providers,
      { provide: APP_BASE_HREF, useValue: root.pathname },
      provideRouter([
        { path: '', pathMatch: 'full', loadComponent: home, title: 'UTI Fantasy Baseball Recaps' },
        { path: 'index.html', loadComponent: home, title: 'UTI Fantasy Baseball Recaps' },
        { path: 'team.html', loadComponent: async () => {
          await prepare('team');
          return pages.team.component();
        }, title: 'Team | Union of Ten Idiots' },
      ], withEnabledBlockingInitialNavigation(), withInMemoryScrolling({ scrollPositionRestoration: 'enabled' })),
    ],
  });
}
