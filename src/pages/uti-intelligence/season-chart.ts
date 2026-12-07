import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { SeasonChartData } from '../../domain/league/league-history';

@Component({
  selector: 'div[utiSeasonChart]',
  standalone: true,
  templateUrl: './season-chart.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeasonChart {
  readonly kind = input.required<'allPlay' | 'power' | 'luck' | 'category'>({ alias: 'utiSeasonChart' });
  readonly data = input<SeasonChartData>();

  protected readonly ranks = computed(() => {
    const data = this.data();
    if (!data) return [];
    if (this.kind() === 'power') {
      return data.power.map(row => {
        const value = Math.max(0, Math.min(100, Number(row.rating || 0) * 100));
        return {
          team: row.team, width: Math.max(3, value), value: value.toFixed(1),
          detail: `AP ${this.percent(row.allPlayPct)} · CAT ${this.percent(row.categoryPct)} · FORM ${this.percent(row.recentPct)}`,
        };
      });
    }
    const max = Math.max(...data.allPlay.map(row => Number(row.winPct || 0)), 0.01);
    return data.allPlay.map(row => ({
      team: row.team, width: Math.max(3, Number(row.winPct || 0) / max * 100),
      value: this.percent(row.winPct), detail: `${row.wins}-${row.losses}-${row.ties}`,
    }));
  });
  protected readonly luck = computed(() => {
    const rows = this.data()?.luck ?? [];
    const max = Math.max(...rows.map(row => Math.abs(row.luck || 0)), 0.01);
    return rows.map(row => ({
      team: row.team,
      width: Math.abs(row.luck) / max * 50,
      positive: row.luck >= 0,
      value: `${row.luck >= 0 ? '+' : ''}${row.luck.toFixed(2)}`,
      detail: `${row.actualPoints.toFixed(1)} actual · ${row.expectedPoints.toFixed(2)} expected`,
    }));
  });

  protected percent(value: number) {
    return `${(Number(value || 0) * 100).toFixed(1)}%`;
  }

  protected logo(team: string) {
    return this.data()?.logos[team] ?? '';
  }

  protected teamLink(team: string) {
    return 'team.html?team=' + encodeURIComponent(team);
  }
}
