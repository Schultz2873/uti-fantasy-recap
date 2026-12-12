export interface LeagueDto {
  id: string;
  slug: string;
  displayName: string;
}

export interface SeasonDto {
  id: string;
  leagueId: string;
  year: number;
  status: string;
  sourceSystem: string;
  sourceLeagueId: string | null;
}

export interface SeasonTeamDto {
  id: string;
  franchiseId: string;
  seasonId: string;
  season: number;
  displayName: string;
  legacySlug: string;
  fantraxTeamId: string | null;
}

export interface MlbStatsPage<T> {
  players: T[];
}

export interface MlbBattingTotals {
  homeRuns: number | null;
  rbi: number | null;
  hits: number | null;
}

export interface MlbPitchingTotals {
  outs: number | null;
  strikeOuts: number | null;
  earnedRuns: number | null;
}

export interface RosterEntryDto {
  playerId: string;
  assetId: string;
  role: 'HITTER' | 'PITCHER';
  fantraxPlayerIds: string[];
  mlbId: number | null;
  name: string;
  slot: string;
  status: string;
  mlbTeam: string;
  position: string;
  displayOrder: number;
}

export interface TeamRosterDto {
  teamId: string;
  teamName: string;
  season: number;
  snapshotId: string;
  observedOn: string;
  importedAt: string;
  sourceSystem: string;
  entries: RosterEntryDto[];
}
