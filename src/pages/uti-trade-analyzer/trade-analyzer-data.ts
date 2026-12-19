import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { LeagueApi, LEAGUE_API_CONFIG } from '../../shared/league-api/league-api';
import type { TradeHistoryRequest } from '../../shared/league-api/league-api-dtos';
import { databaseRoster, type ExpertRank } from './trade-roster';
import { TEAM_NAMES } from './trade-analyzer-model';

export type ScoreMode = 'dynasty' | 'performance';
export interface Player {
  name: string;
  id?: string | number;
  assetId?: string;
  playerId?: string;
  mlbId?: number | null;
  fantraxPlayerIds?: string[];
  teamId?: string;
  snapshotId?: string;
  dropEligible?: boolean | null;
  minorEligible?: boolean | null;
  ilEligible?: boolean | null;
  rosterStatus?: string;
  rosterPosition?: string;
  role?: 'HITTER' | 'PITCHER';
  aliases?: string[];
  prospectRank?: number | null;
  identityMatch?: 'mlb' | 'reviewed' | 'rank-only' | 'ambiguous' | 'unmatched';
  fantasyTeam?: string;
  mlbTeam?: string;
  positions?: string[];
  age?: number | string;
  dynastyValue?: number | null;
  tier?: string;
  categoryType?: string;
  categoryFit?: number;
  categoryScores?: Record<string, number>;
  currentProduction?: number;
  futureUpside?: number;
  riskPenalty?: number;
  riskTier?: string;
  futureTier?: string;
  assetType?: string;
  draftYear?: number;
  draftRound?: number;
  pickLabel?: string;
  originalTeamId?: string;
  draftSlot?: number;
  performanceRank?: number;
  performanceSeason?: number;
  performanceStats?: Record<string, string | number>;
  dynastyRank?: number;
  dynastyOutlook?: number | null;
  dynastyBreakdown?: {
    baseline: number | null;
    productionScore: number | null;
    productionWeight: number;
    seasons: { season: number; score: number | null; reliability: number }[];
  };
  dynastyConfidence?: string;
}
export interface Ranking {
  position?: string;
  player: string;
  rank: number;
}
interface Rosters {
  updated?: string;
  teams: Record<string, unknown[]>;
}
interface ExportScores {
  season: number;
  imported: string;
}
interface Tiers {
  baseballTier(player: Player, mode: ScoreMode, rankings: Ranking[]): string;
  packageTiers(players: Player[], mode: ScoreMode, rankings: Ranking[]): string;
  isTop100Prospect(player: Player, rankings: Ranking[]): boolean;
}
interface PackageModel {
  comparePackages(a: Player[], b: Player[], replacement: number | null, enabled: boolean): {
    a: number;
    b: number;
    active: boolean;
  };
  replacementScore(players: Player[]): number | null;
}
interface Outlook {
  buildDynastyOutlook(player: Player): Player;
  withScoreMode(player: Player, mode: ScoreMode): Player;
}
interface TradeGlobals {
  UTI_ROSTERS?: Rosters;
  TOP_100_PLAYERS?: Ranking[];
}

@Injectable()
export class TradeAnalyzerData {
  private readonly document = inject(DOCUMENT);
  private readonly api = inject(LeagueApi);
  private readonly config = inject(LEAGUE_API_CONFIG);

  async history(request: TradeHistoryRequest) {
    if (!this.config.tradeRoster || !this.config.tradeHistory || this.config.source !== 'api') {
      throw new Error('History requires the enabled database roster.');
    }
    const { loadTradeHistory } = await import('./trade-history');
    return loadTradeHistory(this.api,request);
  }

  async load(mode: ScoreMode) {
    const browser = this.document.defaultView as (Window & TradeGlobals) | null;
    if (!browser) throw Error('Trade Analyzer needs a browser window.');
    const rankings = browser.TOP_100_PLAYERS ?? [];

    const tiers = await this.importModule<Tiers>('../scripts/baseball-tiers.mjs?v=explicit-rankings-1');
    const useApi = this.config.source === 'api' && this.config.tradeRoster;
    const players = await this.loadPlayers().catch(error => {
      if (!useApi) throw error;
      return [];
    });

    const packageModel = await this.importModule<PackageModel>('../scripts/trade-package-values.mjs');
    const ratings = await Promise.all([
      this.importModule<{ fantraxPlayerScores: ExportScores }>('../data/fantrax-player-scores.js'),
      this.importModule<{ applyExportScore(player: Player, scores: ExportScores): Player }>('../scripts/fantrax-player-scores.mjs'),
      this.importModule<Outlook>('../scripts/dynasty-outlook.mjs'),
    ]).catch(error => {
      if (!useApi) throw error;
      return null;
    });

    let warning = '';
    let roster;
    if (useApi) {
      try {
        const [season, experts] = await Promise.all([
          this.api.seasonRosters(),
          this.importModule<{ fantraxHQRankings: { players: ExpertRank[] } }>('../data/fantraxhq-rankings.js')
            .then(module => module.fantraxHQRankings.players).catch(() => []),
        ]);
        roster = databaseRoster(season, players, rankings, experts);
      } catch {
        if (!this.config.staticFallback) throw Error('Database rosters are unavailable. Please retry.');
        warning = 'Database rosters unavailable. Using the complete static snapshot.';
      }
    }
    if (!roster) {
      const rosters = browser.UTI_ROSTERS;
      if (!rosters || !players.length) throw Error('Static roster or valuation data unavailable.');
      const { reconcileRosters } = await this.importModule<{
        reconcileRosters(players: Player[], rosters: Rosters): Player[];
      }>('../scripts/trade-rosters.mjs');
      roster = {
        players: reconcileRosters(players, rosters),
        teams: TEAM_NAMES.map(name => ({ id: name, name })),
        source: 'Static rosters · ' + (rosters.updated ?? 'Date unavailable'),
        snapshotId: null,
      };
    }
    if (!players.length) warning = 'Dynasty catalog unavailable. Players remain selectable.';
    const scores = ratings?.[0].fantraxPlayerScores;
    const outlook = ratings?.[2];
    if (!ratings) warning += ' Ratings unavailable. Players remain selectable.';
    const rate = (player: Player): Player => {
      if (!ratings || !scores || !outlook) return { ...player, dynastyValue: null, dynastyRank: undefined };
      const scored = ratings[1].applyExportScore(player, scores);
      return outlook.withScoreMode(outlook.buildDynastyOutlook(scored), mode);
    };
    return {
      teams: roster.teams,
      source: roster.source,
      warning,
      snapshotId: roster.snapshotId,
      players: roster.players.map(rate)
        .sort((a, b) => (b.dynastyValue ?? 0) - (a.dynastyValue ?? 0)),
      ratingsSummary: scores ? `${scores.season} actual Fantrax league scores / Imported ${scores.imported.slice(0, 10)} / ${roster.source}` : roster.source,
      baseballTier: (player: Player, scoreMode: ScoreMode) => tiers.baseballTier(player, scoreMode, rankings),
      packageTiers: (players: Player[], scoreMode: ScoreMode) => tiers.packageTiers(players, scoreMode, rankings),
      isTop100Prospect: (player: Player) => tiers.isTop100Prospect(player, rankings),
      packageModel,
      withScoreMode: outlook?.withScoreMode ?? rate,
    };
  }

  private importModule<T>(relativePath: string): Promise<T> {
    const url = new URL(relativePath, this.document.URL);
    return import(url.href);
  }

  private async loadPlayers(): Promise<Player[]> {
    const candidates = new Set(['../data/players.js', '/data/players.js', 'data/players.js']
      .map(path => new URL(path, this.document.URL).href));
    const failures = [];
    const version = `dynasty-outlook-${new Date().toISOString().slice(0, 10)}`;

    for (const candidate of candidates) {
      const url = new URL(candidate);
      url.searchParams.set('v', version);
      try {
        const { players } = await this.importModule<{ players?: Player[] }>(url.href);
        if (Array.isArray(players)) return players;
        throw Error('The module did not export a players array.');
      } catch (error) {
        failures.push(`${url.href} — ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    throw Error(`Could not load players.js. Tried:\n${failures.join('\n')}`);
  }
}

