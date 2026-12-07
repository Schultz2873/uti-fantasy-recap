import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { HomeRunPoolData } from './home-run-pool-data';

@Component({
  selector: '[uti-home-run-champion]',
  standalone: true,
  providers: [HomeRunPoolData],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-run-champion.html',
  host: { '[hidden]': '!champion()' },
})
export class HomeRunChampion {
  protected readonly data = inject(HomeRunPoolData);
  protected readonly champion = computed(() => {
    const result = this.data.result();
    if (!this.data.final || result.status !== 'ready') return undefined;
    const [first, second] = result.standings;
    if (!first) return undefined;
    return {
      ...first,
      logo: this.data.logo(first.fantasyTeam),
      hitters: [...first.players].sort((a, b) => b.homeRuns - a.homeRuns),
      runnerUp: second?.fantasyTeam,
      margin: second ? first.totalHomeRuns - second.totalHomeRuns : 0,
    };
  });

  constructor() {
    afterNextRender(() => {
      if (this.data.final) this.data.start();
    });
  }
}
