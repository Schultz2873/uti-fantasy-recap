import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { HomeRunPoolData } from './home-run-pool-data';

@Component({
  selector: 'uti-page',
  standalone: true,
  providers: [HomeRunPoolData],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-run-pool-page.html',
})
export class HomeRunPoolPage {
  protected readonly data = inject(HomeRunPoolData);
  protected readonly standings = computed(() => {
    const result = this.data.result();
    return result.status === 'ready' ? result.standings : [];
  });
  protected readonly title = computed(() => this.data.final && this.data.result().status === 'ready'
    ? `${this.data.season} Final Standings` : 'Full Standings');
  protected readonly subtitle = computed(() => {
    const winner = this.standings()[0];
    return this.data.final && winner
      ? `${winner.fantasyTeam} won the ${this.data.season} pool with ${winner.totalHomeRuns} HR. A new pool starts in ${this.data.season + 1}.`
      : 'Live season HR totals for every Home Run Pool team.';
  });
  protected readonly statusText = computed(() => {
    const result = this.data.result();
    if (result.status !== 'ready') return result.status === 'loading' ? 'Loading…' : 'Standings unavailable';
    if (this.data.final) return `Final · ${this.data.season} season`;
    return 'Updated ' + result.updatedAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  });

  constructor() {
    afterNextRender(() => this.data.start());
  }
}
