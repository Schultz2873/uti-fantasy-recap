export type StatGroup = 'hitting' | 'pitching';

export interface MlbSplit {
  stat?: Readonly<Record<string, string | number | undefined>>;
  player?: { fullName?: string; id?: number };
  team?: { id?: number; name?: string };
}

export async function fetchSeasonStats(group: StatGroup, season: number, signal: AbortSignal): Promise<MlbSplit[]> {
  const url = new URL('https://statsapi.mlb.com/api/v1/stats');
  url.search = new URLSearchParams({
    stats: 'season', group, playerPool: 'all', sportIds: '1', gameType: 'R',
    season: String(season), limit: '5000',
  }).toString();
  const response = await fetch(url, { signal });
  if (!response.ok) throw Error(`Could not load ${group} season stats (${response.status}).`);
  const payload: { stats?: { splits?: MlbSplit[] }[] } = await response.json();
  return payload.stats?.[0]?.splits ?? [];
}
