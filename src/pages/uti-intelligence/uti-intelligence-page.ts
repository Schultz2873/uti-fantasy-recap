import { NgTemplateOutlet } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import type { buildLeagueHistory } from '../../domain/league/league-history';
import { LeagueHistoryService } from '../../shared/league-history/league-history-service';
import { SeasonBoard, type SeasonBoardConfig } from './season-board';
import { seasonBoards } from './season-board-config';

type History = ReturnType<typeof buildLeagueHistory>;

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [NgTemplateOutlet, SeasonBoard],
  templateUrl: './uti-intelligence-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:hashchange)': 'readSeasonFromHash()',
  },
})
export class UtiIntelligencePage {
  private readonly historyService = inject(LeagueHistoryService);
  protected readonly season = signal('2026');
  protected readonly seasons: readonly SeasonBoardConfig[] = seasonBoards;
  private readonly history = signal<History | null>(null);
  protected readonly error = signal('');
  protected readonly boardsData = computed(() => {
    const history = this.history();
    return Object.fromEntries(this.seasons.map(({ year }) => [year, history?.seasonBoard(year)]));
  });
  protected readonly trophies = computed(() => this.history()?.trophyRoom());
  protected readonly trend = computed(() => this.history()?.franchiseTrend() ?? []);
  protected readonly finalStandings = computed(() => this.history()?.finalStandings(2022) ?? []);
  protected readonly teams = computed(() => this.history()?.franchiseTeams() ?? []);
  protected readonly medals = computed(() => this.history()?.medals ?? []);
  protected readonly opponentTeam = signal('');
  protected readonly recordType = signal('all');
  protected readonly franchise = computed(() => this.history()?.franchiseResume(this.recordType()));
  protected readonly headToHead = computed(() => this.opponentTeam() ? this.history()?.headToHead(this.opponentTeam()) : undefined);

  constructor() {
    this.readSeasonFromHash();
    afterNextRender(() => void this.load());
  }

  protected readSeasonFromHash() {
    const season = location.hash.match(/^#season-(202[2-6])$/)?.[1];
    if (season) this.season.set(season);
  }

  protected readonly logo = (team: string) => this.history()?.logoFor(team);

  protected teamLink(team: string) {
    return 'team.html?team=' + encodeURIComponent(team);
  }

  private async load() {
    try {
      const history = await this.historyService.load();
      this.history.set(history);
      const teams = this.teams();
      this.opponentTeam.set(teams.includes('Gunnarrhea') ? 'Gunnarrhea' : teams[0] ?? '');
    } catch (error) {
      console.error('League history could not load.', error);
      this.error.set('League history is unavailable. Refresh to try again.');
    }
  }
}
