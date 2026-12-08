import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { LEAGUE_API_CONFIG, LeagueApi } from '../../shared/league-api/league-api';
import type { RosterEntryDto } from '../../shared/league-api/league-api-dtos';
import type { LineupSnapshots, RosterPlayer } from './team-lineup-data';

export function toLineupPlayer(entry: RosterEntryDto): RosterPlayer {
  return [entry.slot, entry.status, entry.name, entry.mlbTeam, entry.position,
    entry.mlbId ?? undefined, entry];
}

type ReadySource = 'static' | 'fallback' | 'api';

export type TeamRosterState =
  | { source: ReadySource; snapshots: LineupSnapshots; notice: string }
  | { source: 'empty' | 'error'; notice: string };

@Injectable({ providedIn: 'root' })
export class TeamRosterSource {
  private readonly browser = inject(DOCUMENT).defaultView as (Window & LineupSnapshots) | null;
  private readonly config = inject(LEAGUE_API_CONFIG);
  private readonly api = inject(LeagueApi);

  async load(): Promise<TeamRosterState> {
    const staticSnapshots = {
      UTI_ROSTERS: this.browser?.UTI_ROSTERS,
      UTI_SHOW_RATINGS: this.browser?.UTI_SHOW_RATINGS,
    };
    const hasStatic = Object.keys(staticSnapshots.UTI_ROSTERS?.teams ?? {}).length > 0;
    const updated = staticSnapshots.UTI_ROSTERS?.updated;
    const staticNotice = updated ? `Static roster snapshot · ${updated}` : 'Static roster snapshot';
    if (this.config.source === 'static') {
      return hasStatic
        ? { source: 'static', snapshots: staticSnapshots, notice: staticNotice }
        : { source: 'empty', notice: 'The static roster snapshot has no teams.' };
    }

    try {
      const { season, teams, rosters } = await this.api.seasonRosters();
      if (!season || !teams.length) {
        return { source: 'empty', notice: `No teams are available from the roster API for ${this.config.rosterSeason}.` };
      }
      const rosterTeams = Object.fromEntries(teams.map((team, index) => [
        team.displayName,
        [...rosters[index].entries].sort((a, b) => a.displayOrder - b.displayOrder).map(toLineupPlayer),
      ]));
      return {
        source: 'api',
        snapshots: {
          UTI_ROSTERS: { teams: rosterTeams },
          UTI_SHOW_RATINGS: staticSnapshots.UTI_SHOW_RATINGS,
        },
        notice: `${season.year} roster via API · Snapshot ${rosters[0].observedOn}`,
      };
    } catch (error) {
      console.error('The roster API could not load.', error);
      return this.config.staticFallback && hasStatic
        ? { source: 'fallback', snapshots: staticSnapshots, notice: `Roster API unavailable. ${staticNotice}` }
        : { source: 'error', notice: 'The roster API is unavailable. Try again.' };
    }
  }
}
