import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { leagueAnalytics } from '../../domain/league/league-analytics';

interface Recap {
  label: string;
  title: string;
  summary: string;
  href: string;
}
interface WeeklyRow {
  team: string;
  week: number | string;
  round?: string;
  [category: string]: unknown;
}
interface Matchup {
  round: string;
  winner: { team: string; score: number };
  loser: { team: string; score: number };
  tie: boolean;
}
interface Analytics {
  CATEGORY_RULES: Record<string, string>;
  uniqueMatchups(rows: WeeklyRow[]): Matchup[];
  buildSummary(rows: WeeklyRow[]): {
    allRows: WeeklyRow[];
    powerRankings: { team: string }[];
    officialRecords: Record<string, { wins: number; losses: number; ties: number }>;
  };
  teamStreaks(rows: WeeklyRow[]): Record<string, { current?: { type: 'W' | 'L' | 'T' | null; length: number } }>;
}
interface PrizeMoney {
  homepageCard?: 'auto' | 'show' | 'hide';
  currency?: string;
  currentTotal?: number | null;
  basePool?: number;
  waiverWireAdded?: number;
  manualAdjustments?: number;
  adjustmentBreakdown?: { label: string; amount: number }[];
  weeklyWinner?: { team?: string; week?: string; category?: string; result?: string; prize?: number };
}
interface DashboardSnapshots {
  UTI_RECAPS?: Recap[];
  TEAM_LOGOS?: Record<string, string>;
  UTI_WEEKLY_TEAM_STATS?: WeeklyRow[];
  UTI_DRAFT_ORDER?: { season: number; draftDay?: string | null; openingDay?: string | null; picks: string[] };
  PRIZE_MONEY_DATA?: PrizeMoney;
}

const hitting = ['R', 'HR', 'RBI', 'BB', 'SO', 'NSB', 'AVG', 'TB'];
const pitching = ['W', 'L', 'QS', 'NS', 'K', 'ERA', 'WHIP', 'BAA'];

function score(categories: string[], winner: WeeklyRow | undefined, loser: WeeklyRow | undefined, rules: Analytics['CATEGORY_RULES']) {
  let wins = 0;
  let losses = 0;
  for (const category of categories) {
    const a = Number(winner?.[category]);
    const b = Number(loser?.[category]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (a === b) {
      wins += 0.5;
      losses += 0.5;
    } else if (rules[category] === 'low' ? a < b : a > b) {
      wins++;
    } else {
      losses++;
    }
  }
  return `${wins}–${losses}`;
}

@Injectable()
export class HomeDashboardData {
  private readonly snapshots = inject(DOCUMENT).defaultView as (Window & DashboardSnapshots) | null;
  private readonly rows = this.snapshots?.UTI_WEEKLY_TEAM_STATS ?? [];
  private readonly analytics: Analytics = leagueAnalytics;
  private readonly ready = this.rows.length > 0 && !!this.analytics;
  readonly recap = this.snapshots?.UTI_RECAPS?.[0];
  readonly recapSeason = this.recap?.href.match(/^(\d{4})\//)?.[1];
  readonly prize = this.snapshots?.PRIZE_MONEY_DATA ?? {};
  readonly draft = this.snapshots?.UTI_DRAFT_ORDER;
  readonly showPrize = this.ready && this.isPrizeSeason();
  readonly showDraft = this.ready && !this.showPrize && !!this.draft?.picks.length;
  readonly scoreboard = this.buildScoreboard();
  readonly standings = this.buildStandings();

  teamLogo(team: string) {
    return this.snapshots?.TEAM_LOGOS?.[team];
  }

  private isPrizeSeason() {
    if (this.prize.homepageCard === 'show') return true;
    if (this.prize.homepageCard === 'hide') return false;
    const month = new Date().getMonth();
    return (month >= 2 && month <= 7) || !this.rows.some(row => /championship/i.test(row.round ?? ''));
  }

  private buildScoreboard() {
    if (!this.ready || !this.analytics) return undefined;
    const latest = Math.max(...this.rows.map(row => Number(row.week)).filter(Number.isFinite));
    const week = this.rows.filter(row => Number(row.week) === latest);
    const rules = this.analytics.CATEGORY_RULES;
    const games = this.analytics.uniqueMatchups(week).map(game => {
      const winner = week.find(row => row.team === game.winner.team);
      const loser = week.find(row => row.team === game.loser.team);
      return { ...game, hitting: score(hitting, winner, loser, rules), pitching: score(pitching, winner, loser, rules) };
    });
    const round = games[0]?.round;
    const champion = /championship/i.test(round ?? '') && games.length === 1 && !games[0].tie ? games[0] : undefined;
    return { games, label: round || `Week ${latest}`, champion };
  }

  private buildStandings() {
    if (!this.ready || !this.analytics) return [];
    const summary = this.analytics.buildSummary(this.rows);
    const streaks = this.analytics.teamStreaks(summary.allRows);
    return summary.powerRankings.map(({ team }) => {
      const record = summary.officialRecords[team];
      const streak = streaks[team]?.current;
      const label = streak?.type ? { W: 'win', L: 'loss', T: 'tie' }[streak.type] : '';
      return {
        team,
        record: record ? `${record.wins}-${record.losses}-${record.ties}` : '—',
        streak: streak?.type ? {
          type: streak.type,
          text: `${streak.type}${streak.length}`,
          title: `${streak.length}-game ${label} streak`,
        } : undefined,
      };
    });
  }
}
