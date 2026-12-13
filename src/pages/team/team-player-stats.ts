import { catchError, combineLatest, map, of, shareReplay, startWith, switchMap, type Observable } from 'rxjs';
import type { LeagueApi } from '../../shared/league-api/league-api';
import type { MlbBattingTotals, MlbPitchingTotals, MlbStatsObservation, MlbStatsPage } from '../../shared/league-api/league-api-dtos';

export const MLB_SEASONS = [2026, 2025, 2024, 2023] as const;

type StatGroup<T> =
  | { status: 'loading' | 'empty' | 'error' }
  | { status: 'ready'; totals: T; observation: MlbStatsObservation | null };

function statGroup<T>(request: Observable<MlbStatsPage<T>>): Observable<StatGroup<T>> {
  return request.pipe(
    map(({ observation, players }): StatGroup<T> => players.length
      ? { status: 'ready', totals: players[0], observation: observation ?? null }
      : { status: 'empty' }),
    catchError(() => of<StatGroup<T>>({ status: 'error' })),
    startWith<StatGroup<T>>({ status: 'loading' }),
  );
}

export function playerStats<T extends { mlbId: number | null; season: number }>(
  requests: Observable<T | null>,
  api: Pick<LeagueApi, 'batting' | 'pitching'>,
) {
  return requests.pipe(switchMap(request => {
    if (!request?.mlbId) return of(null);
    const { mlbId, season } = request;
    return seasonStats(api, season, mlbId).pipe(map(groups => ({ request, ...groups })));
  }));
}

export function pitchingInnings(outs: number | null): string | null {
  return outs === null ? null : `${Math.floor(outs / 3)}.${outs % 3}`;
}

type StatsApi = Pick<LeagueApi, 'batting' | 'pitching'>;

// Keep successful totals for the current MLB player so the detail and history views share requests.
export function sharePlayerStats(api: StatsApi): StatsApi {
  function byPlayer<T>(load: (season: number, mlbId: number) => Observable<MlbStatsPage<T>>) {
    let playerId: number | undefined;
    const seasons = new Map<number, Observable<MlbStatsPage<T>>>();
    return (season: number, mlbId: number) => {
      if (playerId !== mlbId) {
        seasons.clear();
        playerId = mlbId;
      }
      const existing = seasons.get(season);
      if (existing) return existing;
      const request = load(season, mlbId).pipe(shareReplay({ bufferSize: 1, refCount: true }));
      seasons.set(season, request);
      return request;
    };
  }
  return {
    batting: byPlayer((season, mlbId) => api.batting(season, mlbId)),
    pitching: byPlayer((season, mlbId) => api.pitching(season, mlbId)),
  };
}

function seasonStats(api: StatsApi, season: number, mlbId: number) {
  return combineLatest({
    batting: statGroup(api.batting(season, mlbId)),
    pitching: statGroup(api.pitching(season, mlbId)),
  });
}

export function playerHistory<T extends { mlbId: number }>(requests: Observable<T | null>, api: StatsApi) {
  return requests.pipe(switchMap(request => {
    if (!request) return of(null);
    return combineLatest(MLB_SEASONS.map(season =>
      seasonStats(api, season, request.mlbId).pipe(map(groups => ({ season, ...groups }))),
    )).pipe(map(rows => ({ request, rows })));
  }));
}

function rate(numerator: number | null, denominator: number | null, decimals: number): string | null {
  return numerator === null || denominator === null || denominator === 0
    ? null
    : (numerator / denominator).toFixed(decimals);
}

export function battingRates(stats: MlbBattingTotals) {
  return {
    average: rate(stats.hits, stats.atBats, 3)?.replace(/^0/, '') ?? null,
    slugging: rate(stats.totalBases, stats.atBats, 3)?.replace(/^0/, '') ?? null,
    netStolenBases: stats.stolenBases === null || stats.caughtStealing === null
      ? null
      : stats.stolenBases - stats.caughtStealing,
  };
}

export function pitchingRates(stats: MlbPitchingTotals) {
  return {
    era: rate(stats.earnedRuns === null ? null : stats.earnedRuns * 27, stats.outs, 2),
    whip: rate(stats.baseOnBalls === null || stats.hits === null ? null : (stats.baseOnBalls + stats.hits) * 3, stats.outs, 2),
  };
}

export function battingMetrics(stats: MlbBattingTotals) {
  const { average, slugging, netStolenBases } = battingRates(stats);
  return [
    { label: 'AVG', value: average }, { label: 'HR', value: stats.homeRuns },
    { label: 'RBI', value: stats.rbi }, { label: 'SLG', value: slugging },
    { label: 'Hits', value: stats.hits }, { label: 'Runs', value: stats.runs },
    { label: 'Net stolen bases', value: netStolenBases }, { label: 'Stolen bases', value: stats.stolenBases },
    { label: 'Caught stealing', value: stats.caughtStealing }, { label: 'Games', value: stats.gamesPlayed },
    { label: 'Plate appearances', value: stats.plateAppearances }, { label: 'At-bats', value: stats.atBats },
    { label: 'Total bases', value: stats.totalBases }, { label: 'Walks', value: stats.baseOnBalls },
    { label: 'Doubles', value: stats.doubles ?? null }, { label: 'Triples', value: stats.triples ?? null },
    { label: 'Hit by pitch', value: stats.hitByPitch ?? null }, { label: 'Sacrifice flies', value: stats.sacrificeFlies ?? null },
    { label: 'Strikeouts', value: stats.strikeOuts },
  ];
}

export function pitchingMetrics(stats: MlbPitchingTotals) {
  const { era, whip } = pitchingRates(stats);
  return [
    { label: 'ERA', value: era }, { label: 'WHIP', value: whip },
    { label: 'IP', value: pitchingInnings(stats.outs) }, { label: 'Strikeouts', value: stats.strikeOuts },
    { label: 'Earned runs', value: stats.earnedRuns }, { label: 'Wins', value: stats.wins },
    { label: 'Losses', value: stats.losses }, { label: 'Quality starts', value: stats.qualityStarts },
    { label: 'Saves', value: stats.saves }, { label: 'Blown saves', value: stats.blownSaves },
    { label: 'Holds', value: stats.holds ?? null },
    { label: 'Games', value: stats.gamesPitched }, { label: 'Starts', value: stats.gamesStarted },
    { label: 'Hits allowed', value: stats.hits }, { label: 'Walks', value: stats.baseOnBalls },
    { label: 'Opponent at-bats', value: stats.atBats },
  ];
}

export function statsObservations(groups: {
  batting: StatGroup<MlbBattingTotals>;
  pitching: StatGroup<MlbPitchingTotals>;
}) {
  const batting = groups.batting.status === 'ready' ? groups.batting.observation : null;
  const pitching = groups.pitching.status === 'ready' ? groups.pitching.observation : null;
  if (batting && pitching && (batting.source !== pitching.source || batting.observedAt !== pitching.observedAt)) {
    return [{ observation: batting, group: 'Batting' }, { observation: pitching, group: 'Pitching' }];
  }
  const observation = batting ?? pitching;
  return observation ? [{ observation, group: '' }] : [];
}

export function historyMaxima(rows: readonly {
  batting: StatGroup<MlbBattingTotals>;
  pitching: StatGroup<MlbPitchingTotals>;
}[]) {
  return rows.reduce((maxima, row) => ({
    homeRuns: Math.max(maxima.homeRuns, row.batting.status === 'ready' ? row.batting.totals.homeRuns ?? 0 : 0),
    outs: Math.max(maxima.outs, row.pitching.status === 'ready' ? row.pitching.totals.outs ?? 0 : 0),
  }), { homeRuns: 1, outs: 1 });
}
