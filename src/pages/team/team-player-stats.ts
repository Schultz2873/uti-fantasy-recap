import { catchError, combineLatest, map, of, startWith, switchMap, type Observable } from 'rxjs';
import type { LeagueApi } from '../../shared/league-api/league-api';
import type { MlbStatsPage } from '../../shared/league-api/league-api-dtos';

export const MLB_SEASONS = [2026, 2025, 2024, 2023] as const;

type StatGroup<T> =
  | { status: 'loading' | 'empty' | 'error' }
  | { status: 'ready'; totals: T };

function statGroup<T>(request: Observable<MlbStatsPage<T>>): Observable<StatGroup<T>> {
  return request.pipe(
    map(({ players }): StatGroup<T> => players.length ? { status: 'ready', totals: players[0] } : { status: 'empty' }),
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
    return combineLatest({
      batting: statGroup(api.batting(season, mlbId)),
      pitching: statGroup(api.pitching(season, mlbId)),
    }).pipe(map(groups => ({ request, ...groups })));
  }));
}

export function pitchingInnings(outs: number | null): string | null {
  return outs === null ? null : `${Math.floor(outs / 3)}.${outs % 3}`;
}
