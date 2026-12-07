import type { MlbSplit } from '../../domain/mlb/season-stats';

export interface PoolTeam {
  fantasyTeam: string;
  players?: readonly string[];
}

function playerKey(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.'’]/g, '')
    .replace(/\s+/g, ' ').toLowerCase().trim();
}

export function rankPoolTeams(teams: readonly PoolTeam[], splits: readonly MlbSplit[]) {
  const stats = new Map<string, { name: string; team: string; homeRuns: number }>();
  for (const split of splits) {
    const name = split.player?.fullName ?? '';
    const key = playerKey(name);
    if (!key) continue;
    const homeRuns = Number(split.stat?.homeRuns ?? 0);
    stats.set(key, {
      name,
      team: split.team?.name ?? '',
      homeRuns: Number.isFinite(homeRuns) ? homeRuns : 0,
    });
  }

  return teams.map(team => {
    const players = (team.players ?? []).map(name => {
      const match = stats.get(playerKey(name));
      return {
        name: match?.name ?? name,
        mlbTeam: match?.team || 'Not found',
        homeRuns: match?.homeRuns ?? 0,
        found: !!match,
      };
    });
    return {
      fantasyTeam: team.fantasyTeam,
      totalHomeRuns: players.reduce((sum, player) => sum + player.homeRuns, 0),
      players,
    };
  }).sort((a, b) => b.totalHomeRuns - a.totalHomeRuns || a.fantasyTeam.localeCompare(b.fantasyTeam));
}

export type PoolStandings = ReturnType<typeof rankPoolTeams>;
