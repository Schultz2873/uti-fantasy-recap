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

export interface MlbStatisticsFreshness {
  mode: 'on-demand' | 'stored' | 'provisional' | 'finalized';
  checkedAt: string | null;
  stale: boolean;
}

export interface CategoryLeadersDto {
  freshness?: MlbStatisticsFreshness;
  season: number;
  observation: MlbStatsObservation | null;
  leaders: {
    label: string;
    group: 'hitting' | 'pitching';
    value: string | number;
    players: {
      id: number;
      name: string;
      mlbClubId: number;
      mlbClubName: string;
      mlbClubAbbreviation: string;
      owner: string | null;
    }[];
  }[];
}

export interface MlbStatsObservation {
  id: string;
  source: string;
  observedAt: string;
}

export interface MlbStatsPage<T> {
  observation: MlbStatsObservation | null;
  players: T[];
}

export interface MlbBattingTotals {
  gamesPlayed: number | null;
  plateAppearances: number | null;
  atBats: number | null;
  hits: number | null;
  runs: number | null;
  homeRuns: number | null;
  rbi: number | null;
  stolenBases: number | null;
  caughtStealing: number | null;
  totalBases: number | null;
  hitByPitch?: number | null;
  sacrificeFlies?: number | null;
  doubles?: number | null;
  triples?: number | null;
  strikeOuts: number | null;
  baseOnBalls: number | null;
}

export interface MlbPitchingTotals {
  gamesPitched: number | null;
  gamesStarted: number | null;
  atBats: number | null;
  hits: number | null;
  earnedRuns: number | null;
  wins: number | null;
  losses: number | null;
  qualityStarts: number | null;
  saves: number | null;
  blownSaves: number | null;
  holds?: number | null;
  strikeOuts: number | null;
  baseOnBalls: number | null;
  outs: number | null;
}

export interface RosterEntryDto {
  dropEligible?: boolean | null;
  minorEligible?: boolean | null;
  ilEligible?: boolean | null;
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

export interface FantasyScoringPeriod {
  number: number;
  startsAt: string;
  endsAt: string;
  playoff: boolean;
  extended: boolean;
  gameCount: number;
  minimumAb: number;
  minimumOuts: number;
}

export interface FantasyPeriodScheduleDto {
  season: number;
  periods: FantasyScoringPeriod[];
}

export interface FantasyPeriodLeadersDto {
  freshness?: MlbStatisticsFreshness;
  season: number;
  period: FantasyScoringPeriod | null;
  currentRoster: { id: string; season: number; observedOn: string } | null;
  leaders: CategoryLeadersDto['leaders'];
}

export interface TradeHistoryRequest {
  snapshotId: string;
  teamA: string;
  teamB: string;
  from: number;
  through: number;
}

export interface TradeHistoryLine {
  year: number;
  status: 'AVAILABLE' | 'PARTIAL' | 'NO_ROLE_STATS' | 'NO_OBSERVATION' | 'UNRESOLVED_IDENTITY';
  stats: Record<string, number | null>;
  missingFields: string[];
}

export interface TradeHistoryAsset {
  assetId: string;
  playerId: string;
  ownerTeamId: string;
  role: RosterEntryDto['role'];
  lines: TradeHistoryLine[];
}

export interface TradeHistoryDto {
  schemaVersion: 1;
  categoryVersion: 1;
  leagueId: string;
  rosterSeason: number;
  snapshotId: string;
  observedOn: string;
  importedAt: string;
  teamIds: string[];
  seasons: {
    year: number;
    observationId: string | null;
    exportVersion: number | null;
    observedAt: string | null;
    status: 'AVAILABLE' | 'NO_OBSERVATION';
  }[];
  assets: TradeHistoryAsset[];
}
