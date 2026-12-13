import { mlbHeadshot } from '../../../shared/player-headshot';
import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { fetchSeasonStats } from '../../../domain/mlb/season-stats';
import { firstValueFrom, fromEvent, takeUntil } from 'rxjs';
import { LEAGUE_API_CONFIG, LeagueApi } from '../../../shared/league-api/league-api';
import type { CategoryLeadersDto, MlbStatisticsFreshness } from '../../../shared/league-api/league-api-dtos';
import { categoryOrder, rankCategoryLeaders, teamAbbreviations } from './leader-rankings';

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

  private readonly api = inject(LeagueApi);
  private readonly config = inject(LEAGUE_API_CONFIG);
  readonly season = this.getSeason();

  readonly fantasyPeriodsEnabled = this.config.fantasyPeriodLeaders === true;

  async schedule(season: number, signal: AbortSignal) {
    signal.throwIfAborted();
    const schedule = await firstValueFrom(this.api.fantasyPeriods(season).pipe(takeUntil(fromEvent(signal, 'abort'))));
    return schedule.season === season ? schedule.periods : [];
  }

  async loadPeriod(season: number, number: number, signal: AbortSignal, onDemand = false) {
    signal.throwIfAborted();
    const response = await firstValueFrom(this.api.fantasyPeriodLeaders(season, number, onDemand)
      .pipe(takeUntil(fromEvent(signal, 'abort'))));
    if (response.season !== season || response.period?.number !== number
        || (response.leaders.length > 0 && !this.complete(response.leaders))) {
      return { leaders: [], currentRoster: null, freshness: null, period: null };
    }
    return { leaders: this.decorateLeaders(response.leaders), currentRoster: response.currentRoster,
      freshness: response.freshness ?? null, period: response.period };
  }

  usesLiveWeek(period: { startsAt: string; endsAt: string }, now = Date.now()) {
    return this.fantasyPeriodsEnabled && this.config.liveFantasyPeriodLeaders === true
      && Date.parse(period.startsAt) <= now && now < Date.parse(period.endsAt);
  }

  usesOnDemand(season: number) {
    return this.config.homeCategoryLeaders === true && this.config.onDemandCategoryLeaders === true
      && season === new Date().getUTCFullYear();
  }

  async load(signal: AbortSignal, season = this.season) {
    return (await this.loadSeason(signal, season)).leaders;
  }

  async loadSeason(signal: AbortSignal, season = this.season) {
    const onDemand = this.usesOnDemand(season);
    signal.throwIfAborted();
    if (season < 2023) return { leaders: [], freshness: null };
    if (this.config.homeCategoryLeaders) {
      try {
        const page = await firstValueFrom(this.api.categoryLeaders(season, onDemand)
          .pipe(takeUntil(fromEvent(signal, 'abort'))));
        const observation = page.observation;
        if (page.season === season && observation?.id && observation.source === 'MLB_STATS_API'
            && Number.isFinite(Date.parse(observation.observedAt)) && this.complete(page.leaders)) {
          const freshness: MlbStatisticsFreshness | null = onDemand
            ? page.freshness ?? { mode: 'stored', checkedAt: observation.observedAt, stale: false } : null;
          return { leaders: this.decorateLeaders(page.leaders), freshness };
        }
        if (onDemand) {
          if (page.season === season && page.observation === null && page.leaders?.length === 0) {
            return { leaders: [], freshness: null };
          }
          throw Error('Incomplete current-season leaderboard');
        }
      } catch (error) {
        signal.throwIfAborted();
        if (onDemand) throw error;
      }
    }
    const [hitting, pitching] = await Promise.all([
      fetchSeasonStats('hitting', season, signal),
      fetchSeasonStats('pitching', season, signal),
    ]);
    const owners = ownership(this.snapshots?.FANTASY_OWNERS);
    const leaders = rankCategoryLeaders({ hitting, pitching }).map(leader => ({
      ...leader,
      players: leader.players.map(player => {
        const name = normalize(player.name);
        const alias = name === 'jacob latz' ? 'jake latz' : name;
        const owner = owners.get(alias) || owners.get(name) || '';
        return this.decorate(player.name, player.team, owner, player.id);
      }),
    }));
    return { leaders, freshness: null };
  }

  private complete(leaders: CategoryLeadersDto['leaders']) {
    return Array.isArray(leaders) && leaders.length === categoryOrder.length
      && leaders.every((leader, index) => leader.label === categoryOrder[index].label
        && leader.group === categoryOrder[index].group && Array.isArray(leader.players)
        && (leader.value === 'N/A' || leader.players.length > 0));
  }

  private decorateLeaders(leaders: CategoryLeadersDto['leaders']) {
    return leaders.map(leader => ({
      ...leader,
      players: (leader.players.length ? leader.players : [{ name: 'N/A' }]).map(player => {
        if (!('id' in player)) return this.decorate(player.name, '', '', undefined);
        const team = teamAbbreviations[player.mlbClubId] || player.mlbClubAbbreviation || player.mlbClubName;
        return this.decorate(player.name, team, player.owner ?? '', player.id);
      }),
    }));
  }

  private decorate(name: string, team: string, owner: string, id?: number) {
    return {
      name, team, owner, id,
      ownerLogo: owner ? this.snapshots?.TEAM_LOGOS?.[owner] : undefined,
      photo: id ? mlbHeadshot(id, 120) : undefined,
    };
  }

  private getSeason() {
    const today = new Date();
    return today.getFullYear() - (today.getMonth() < 3 ? 1 : 0);
  }

}

export type CategoryLeaders = Awaited<ReturnType<CategoryLeadersData['load']>>;
