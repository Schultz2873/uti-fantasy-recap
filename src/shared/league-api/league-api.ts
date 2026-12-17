import { HttpClient } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { firstValueFrom, forkJoin } from 'rxjs';
import { leagueApiConfig } from './league-api-config';
import type { CategoryLeadersDto, FantasyPeriodLeadersDto, FantasyPeriodScheduleDto, LeagueDto, MlbBattingTotals, MlbPitchingTotals, MlbStatsPage, SeasonDto, SeasonTeamDto, TeamRosterDto } from './league-api-dtos';

export interface LeagueApiConfig {
  source: 'static' | 'api';
  baseUrl: string;
  league: string;
  rosterSeason: number;
  staticFallback: boolean;
  tradeRoster?: boolean;
  homeCategoryLeaders?: boolean;
  fantasyPeriodLeaders?: boolean;
  onDemandCategoryLeaders?: boolean;
  liveFantasyPeriodLeaders?: boolean;
}

export const LEAGUE_API_CONFIG = new InjectionToken<LeagueApiConfig>('League API config', {
  factory: () => leagueApiConfig,
});

export interface SeasonRosters {
  league: LeagueDto;
  season: SeasonDto | null;
  teams: SeasonTeamDto[];
  rosters: TeamRosterDto[];
}

@Injectable({ providedIn: 'root' })
export class LeagueApi {
  private readonly http = inject(HttpClient);
  private readonly config = inject(LEAGUE_API_CONFIG);
  private readonly requests = new Map<number, Promise<SeasonRosters>>();

  private readonly teamRequests = new Map<number, Promise<SeasonTeamDto[]>>();

  seasonTeams(year = this.config.rosterSeason): Promise<SeasonTeamDto[]> {
    const existing = this.teamRequests.get(year);
    if (existing) return existing;
    const request = firstValueFrom(this.get<SeasonTeamDto[]>('/teams', { league: this.config.league, season: year }));
    this.teamRequests.set(year, request);
    void request.catch(() => this.teamRequests.delete(year));
    return request;
  }

  seasonRosters(year = this.config.rosterSeason): Promise<SeasonRosters> {
    const existing = this.requests.get(year);
    if (existing) return existing;
    const request = this.fetchSeasonRosters(year).catch(error => {
      this.requests.delete(year);
      throw error;
    });
    this.requests.set(year, request);
    return request;
  }

  categoryLeaders(season: number, onDemand = false) {
    return this.get<CategoryLeadersDto>('/category-leaders', onDemand ? { season, onDemand: 'true' } : { season });
  }

  fantasyPeriods(season: number) {
    return this.get<FantasyPeriodScheduleDto>('/fantasy-periods', { season });
  }

  fantasyPeriodLeaders(season: number, period: number, onDemand = false) {
    return this.get<FantasyPeriodLeadersDto>('/fantasy-period-leaders', onDemand ? { season, period, onDemand: 'true' } : { season, period });
  }

  batting(season: number, mlbId: number) {
    return this.get<MlbStatsPage<MlbBattingTotals>>('/player-stats/batting', { season, mlbId, size: 1 });
  }

  pitching(season: number, mlbId: number) {
    return this.get<MlbStatsPage<MlbPitchingTotals>>('/player-stats/pitching', { season, mlbId, size: 1 });
  }

  private async fetchSeasonRosters(year: number): Promise<SeasonRosters> {
    const { league: slug } = this.config;
    const { leagues, seasons } = await firstValueFrom(forkJoin({
      leagues: this.get<LeagueDto[]>('/leagues'),
      seasons: this.get<SeasonDto[]>('/seasons', { league: slug, season: year }),
    }));
    const league = leagues.find(item => item.slug === slug);
    if (!league) throw new Error(`League "${slug}" is unavailable.`);
    const season = seasons.find(item => item.year === year && item.leagueId === league.id) ?? null;
    if (!season) return { league, season, teams: [], rosters: [] };

    const listedTeams = await this.seasonTeams(year);
    const teams = listedTeams.filter(team => team.season === year && team.seasonId === season.id);
    const rosters = teams.length ? await firstValueFrom(forkJoin(teams.map(team =>
      this.get<TeamRosterDto>(`/teams/${encodeURIComponent(team.id)}/roster`, { season: year }),
    ))) : [];
    if (rosters.some((roster, index) => roster.teamId !== teams[index].id ||
        roster.season !== year || roster.snapshotId !== rosters[0].snapshotId)) {
      throw new Error('The API returned inconsistent roster observations.');
    }
    return { league, season, teams, rosters };
  }

  private get<T>(path: string, params?: Record<string, string | number>) {
    return this.http.get<T>(this.config.baseUrl.replace(/\/$/, '') + path, { params, timeout: 6000 });
  }
}
