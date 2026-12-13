import { mlbHeadshot } from '../../../shared/player-headshot';

const urls = new Map<number, string>();

export function leaderHeadshot(mlbId?: number): string | undefined {
  if (!mlbId) return undefined;
  const cached = urls.get(mlbId);
  if (cached) return cached;
  const url = mlbHeadshot(mlbId, 120);
  urls.set(mlbId, url);
  return url;
}
