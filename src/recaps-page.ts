import { ChangeDetectionStrategy, Component } from '@angular/core';

interface Recap {
  week: number;
  label: string;
  title: string;
  summary: string;
  href: string;
  tags?: string[];
}

@Component({
  selector: 'uti-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page">
      <section class="ui-panel" aria-labelledby="recapsTitle">
        <div class="ui-panel-head">
          <h2 id="recapsTitle">{{ season }} recaps</h2>
        </div>
        <p id="recapCount" class="ui-panel-note">{{ recaps.length }} recaps · newest first</p>
        <ul id="recapList" class="ui-recap-list m-0 grid list-none p-0">
          @for (recap of recaps; track recap.href) {
            <li class="ui-recap">
              <span class="ui-recap-week"><small>Week</small>{{ recap.week }}</span>
              <div class="ui-recap-body">
                <span class="ui-label">{{ recap.label }}</span>
                <a [href]="recap.href">{{ recap.title }}</a>
                <p>{{ recap.summary }}</p>
                @if (recap.tags?.length) {
                  <div class="ui-recap-tags">
                    @for (tag of recap.tags; track $index) {
                      <span>{{ tag }}</span>
                    }
                  </div>
                }
              </div>
            </li>
          }
        </ul>
      </section>
      <div class="footer-note">
        UTI Fantasy Baseball is powered by Busch Light, Malort, and weekly shots from your weekly losers.
      </div>
    </main>
  `,
})
export class RecapsPage {
  protected readonly recaps = (window as Window & { UTI_RECAPS?: Recap[] }).UTI_RECAPS ?? [];
  protected readonly season = this.recaps[0]?.href.split('/')[0] ?? '2026';
}
