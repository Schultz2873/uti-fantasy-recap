import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import type { buildLeagueHistory } from '../../domain/league/league-history';
import { SeasonChart } from './season-chart';

export interface SeasonBoardConfig {
  year: number;
  rangeId: string;
  gridId: string;
  prefix: string;
  note: string;
}

type History = ReturnType<typeof buildLeagueHistory>;
type Leaderboard = 'standings' | 'power' | 'allPlay' | 'luck' | 'category';

@Component({
  selector: 'div[utiSeasonBoard]',
  standalone: true,
  imports: [SeasonChart],
  templateUrl: './season-board.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeasonBoard {
  readonly config = input.required<SeasonBoardConfig>({ alias: 'utiSeasonBoard' });
  readonly data = input<ReturnType<History['seasonBoard']>>();
  readonly logo = input.required<(team: string) => string | undefined>();
  protected readonly selected = signal<Leaderboard>('standings');
  protected readonly tabs = [
    { key: 'standings', suffix: 'Standings', label: 'Standings', note: 'Regular-season record, playoff record, and where each team finished.' },
    { key: 'power', suffix: 'Power', label: 'Power', note: '50% all-play, 30% category strength, 20% recent form.' },
    { key: 'allPlay', suffix: 'AllPlay', label: 'All-Play', note: 'How each team would have done against all nine other teams every week.' },
    { key: 'luck', suffix: 'Luck', label: 'Luck', note: 'Actual results compared with the wins expected from all-play.' },
    { key: 'category', suffix: 'Category', label: 'Categories', note: '' },
  ] as const;

  protected teamLink(team: string) {
    return 'team.html?team=' + encodeURIComponent(team);
  }
}
