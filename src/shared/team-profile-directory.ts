import { inject, Injectable, signal } from '@angular/core';
import { LEAGUE_API_CONFIG, LeagueApi } from './league-api/league-api';
import type { SeasonTeamDto } from './league-api/league-api-dtos';

@Injectable({ providedIn: 'root' })
export class TeamProfileDirectory {
  private readonly api = inject(LeagueApi);
  private readonly config = inject(LEAGUE_API_CONFIG);
  private request?: Promise<SeasonTeamDto[]>;
  private readonly entries = signal<SeasonTeamDto[]>([]);

  load(): Promise<SeasonTeamDto[]> {
    if (this.config.source === 'static') return Promise.resolve([]);
    return this.request ??= this.api.seasonTeams().then(teams => {
      this.entries.set(teams);
      return teams;
    }).catch(() => {
      this.request = undefined;
      return [];
    });
  }

  profileQuery(owner: string) {
    const match = this.entries().find(team => team.displayName.toLowerCase() === owner.toLowerCase());
    return match ? { teamId: match.franchiseId } : { team: owner };
  }
}
