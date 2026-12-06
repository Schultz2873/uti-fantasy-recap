import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

type ScoreMode = 'dynasty' | 'performance';
interface Player {
  name: string;
  dynastyValue?: number | null;
}
interface Ranking {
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
  comparePackages(...args: unknown[]): unknown;
  replacementScore(...args: unknown[]): number;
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

  async load(mode: ScoreMode) {
    const browser = this.document.defaultView as (Window & TradeGlobals) | null;
    if (!browser) throw Error('Trade Analyzer needs a browser window.');
    const rankings = browser.TOP_100_PLAYERS ?? [];

    const tiers = await this.importModule<Tiers>('../scripts/baseball-tiers.mjs?v=explicit-rankings-1');
    const players = await this.loadPlayers();
    const rosters = browser.UTI_ROSTERS;
    if (!rosters) throw Error('The roster snapshot could not load.');

    const [packageModel, { reconcileRosters }, { fantraxPlayerScores }, { applyExportScore }, outlook] =
      await Promise.all([
        this.importModule<PackageModel>('../scripts/trade-package-values.mjs'),
        this.importModule<{ reconcileRosters(players: Player[], rosters: Rosters): Player[] }>('../scripts/trade-rosters.mjs'),
        this.importModule<{ fantraxPlayerScores: ExportScores }>('../data/fantrax-player-scores.js'),
        this.importModule<{ applyExportScore(player: Player, scores: ExportScores): Player }>('../scripts/fantrax-player-scores.mjs'),
        this.importModule<Outlook>('../scripts/dynasty-outlook.mjs'),
      ]);

    return {
      players: reconcileRosters(players, rosters)
        .map(player => outlook.withScoreMode(outlook.buildDynastyOutlook(applyExportScore(player, fantraxPlayerScores)), mode))
        .sort((a, b) => (b.dynastyValue ?? 0) - (a.dynastyValue ?? 0)),
      ratingsSummary: `${fantraxPlayerScores.season} actual Fantrax league scores / Imported ${fantraxPlayerScores.imported.slice(0, 10)} / Rosters ${rosters.updated}`,
      baseballTier: (player: Player, scoreMode: ScoreMode) => tiers.baseballTier(player, scoreMode, rankings),
      packageTiers: (players: Player[], scoreMode: ScoreMode) => tiers.packageTiers(players, scoreMode, rankings),
      isTop100Prospect: (player: Player) => tiers.isTop100Prospect(player, rankings),
      packageModel,
      withScoreMode: outlook.withScoreMode,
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

