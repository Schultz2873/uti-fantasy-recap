import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { leagueAnalytics } from '../../domain/league/league-analytics';
import { AllStarArchive, type AllStarTeam } from './all-star-archive';
import {
  allTrackedRows, categoryRecords, CURRENT_SEASON, FIRST_RECAP_WEEK, LEGACY_TEAM_LOGOS,
  type RecordSnapshots, rivalries, robbedAndStolen, score, seasonStreaks,
} from './record-statistics';

interface RecordBookData extends RecordSnapshots {
  ALL_STAR_TEAMS?: readonly AllStarTeam[];
}

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [AllStarArchive, NgTemplateOutlet],
  templateUrl: './record-book-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecordBookPage {
  private readonly data = window as Window & RecordBookData;
  protected readonly allStarTeams = this.data.ALL_STAR_TEAMS ?? [];
  protected readonly teamLogos = this.data.TEAM_LOGOS ?? {};
  private readonly rows = allTrackedRows(this.data);
  protected readonly seasons = [...new Set(this.rows.map(row => row.season))].sort((a, b) => b - a);
  protected readonly seasonOptions = ['all' as const, ...this.seasons];
  protected readonly selection = signal<'all' | number>('all');
  protected readonly span = computed(() => this.selection() === 'all'
    ? this.seasons.length ? `${this.seasons.at(-1)}–${this.seasons[0]}` : ''
    : this.selection());
  private readonly selectedRows = computed(() => this.selection() === 'all'
    ? this.rows : this.rows.filter(row => row.season === this.selection()));
  private readonly matchups = computed(() => leagueAnalytics.uniqueMatchups(this.selectedRows()));
  protected readonly categories = computed(() => categoryRecords(this.selectedRows()));
  protected readonly blowouts = computed(() => [...this.matchups()].sort((a, b) =>
    b.margin - a.margin || Number(b.season) - Number(a.season) || a.week - b.week).slice(0, 5));
  protected readonly streaks = computed(() => Object.entries(seasonStreaks(this.selectedRows()))
    .sort((a, b) => b[1].longestWin.length - a[1].longestWin.length || a[0].localeCompare(b[0])));
  protected readonly longestLoss = computed(() => [...this.streaks()]
    .sort((a, b) => b[1].longestLoss.length - a[1].longestLoss.length)[0]);
  protected readonly ties = computed(() => this.matchups().filter(matchup => matchup.tie).length);
  protected readonly matchupCount = computed(() => this.matchups().length);
  protected readonly luck = computed(() => {
    const { robbed, stolen } = robbedAndStolen(this.selectedRows());
    const limit = this.selection() === 'all' ? 8 : Infinity;
    return [
      { id: 'rbRobbed', heading: 'Robbed', description: 'Top-3 week against the whole league, still lost', verb: 'Lost', empty: 'Nobody got robbed this season.', entries: robbed.slice(0, limit) },
      { id: 'rbStolen', heading: 'Stolen', description: 'Bottom-3 week against the whole league, still won', verb: 'Won', empty: 'No stolen wins this season.', entries: stolen.slice(0, limit) },
    ];
  });
  private readonly pairs = rivalries(this.rows);
  protected readonly ledgers = [
    { id: 'rbLopsided', heading: 'Most lopsided', pairs: this.pairs.filter(pair => pair.games >= 4)
      .sort((a, b) => b.leaderPct - a.leaderPct || b.games - a.games).slice(0, 6) },
    { id: 'rbEven', heading: 'Closest rivalries', pairs: this.pairs.filter(pair => pair.games >= 6)
      .sort((a, b) => (a.leaderWins - a.trailerWins) - (b.leaderWins - b.trailerWins) || b.games - a.games).slice(0, 4) },
  ];
  protected readonly score = score;

  protected logo(team: string) {
    return LEGACY_TEAM_LOGOS[team] || this.teamLogos[team];
  }

  protected initials(team: string) {
    return team.split(/\s+/).slice(0, 2).map(word => word[0]).join('');
  }

  protected recap(season: number, week: number) {
    return season === CURRENT_SEASON && week >= FIRST_RECAP_WEEK ? `${season}/week${week}.html` : null;
  }

  protected weeks(run: { season?: string; startWeek?: number; endWeek?: number }) {
    if (run.startWeek === undefined) return '';
    const weeks = run.startWeek === run.endWeek ? `Week ${run.startWeek}` : `Weeks ${run.startWeek}–${run.endWeek}`;
    return this.selection() === 'all' ? `${run.season} · ${weeks}` : weeks;
  }
}
