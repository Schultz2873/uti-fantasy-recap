import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { rankCategoryLeaders, type MlbSplit } from './leader-rankings';

type RosterName = string | Partial<Record<'name' | 'playerName' | 'fullName' | 'player' | 'Player' | 'Name', string>>;
interface RosterGroup {
  teamName?: string;
  name?: string;
  owner?: string;
  players?: RosterName[];
  roster?: RosterName[];
}
interface LeagueSnapshots {
  FANTASY_OWNERS?: Record<string, string> | RosterGroup[];
  TEAM_LOGOS?: Record<string, string>;
}

function normalize(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*-\s*[HP]\s*$/i, '')
    .replace(/[.'’]/g, '')
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/gi, '')
    .replace(/\s+/g, ' ').toLowerCase().trim();
}

function ownership(source: LeagueSnapshots['FANTASY_OWNERS']) {
  const owners = new Map<string, string>();
  if (Array.isArray(source)) {
    for (const team of source) {
      const owner = team?.teamName || team?.name || team?.owner;
      if (!owner) continue;
      for (const entry of team.players ?? team.roster ?? []) {
        const name = typeof entry === 'string' ? entry
          : entry?.name || entry?.playerName || entry?.fullName || entry?.player || entry?.Player || entry?.Name;
        if (name) owners.set(normalize(name), owner);
      }
    }
  } else {
    for (const [player, owner] of Object.entries(source ?? {})) {
      if (typeof owner === 'string') owners.set(normalize(player), owner);
    }
  }
  return owners;
}

@Injectable()
export class CategoryLeadersData {
  private readonly snapshots = inject(DOCUMENT).defaultView as (Window & LeagueSnapshots) | null;

  readonly season = this.getSeason();

  async load(signal: AbortSignal) {
    const [hitting, pitching] = await Promise.all([
      this.fetchStats('hitting', signal),
      this.fetchStats('pitching', signal),
    ]);
    const owners = ownership(this.snapshots?.FANTASY_OWNERS);
    return rankCategoryLeaders({ hitting, pitching }).map(leader => ({
      ...leader,
      players: leader.players.map(player => {
        const name = normalize(player.name);
        const alias = name === 'jacob latz' ? 'jake latz' : name;
        const owner = owners.get(alias) || owners.get(name) || '';
        return {
          ...player,
          owner,
          ownerLogo: owner ? this.snapshots?.TEAM_LOGOS?.[owner] : undefined,
          photo: player.id
            ? `https://img.mlbstatic.com/mlb-photos/image/upload/d_people:generic:headshot:67:current.png/w_120,q_auto:best/v1/people/${player.id}/headshot/67/current`
            : undefined,
        };
      }),
    }));
  }

  private getSeason() {
    const today = new Date();
    return today.getFullYear() - (today.getMonth() < 3 ? 1 : 0);
  }

  private async fetchStats(group: 'hitting' | 'pitching', signal: AbortSignal): Promise<MlbSplit[]> {
    const url = new URL('https://statsapi.mlb.com/api/v1/stats');
    url.search = new URLSearchParams({
      stats: 'season', group, playerPool: 'all', sportIds: '1', gameType: 'R',
      season: String(this.season), limit: '5000',
    }).toString();
    const response = await fetch(url, { signal });
    if (!response.ok) throw Error(`Could not load ${group} season stats (${response.status}).`);
    const payload: { stats?: { splits?: MlbSplit[] }[] } = await response.json();
    return payload.stats?.[0]?.splits ?? [];
  }
}

export type CategoryLeaders = Awaited<ReturnType<CategoryLeadersData['load']>>;
