import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RecapCard, type Recap } from './recap-card';

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [RecapCard],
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
            <li uti-recap-card class="ui-recap" [recap]="recap"></li>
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
