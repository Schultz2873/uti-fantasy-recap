import type { LeagueApi, SeasonRosters } from '../../shared/league-api/league-api';
import type { TradeHistoryAsset, TradeHistoryDto, TradeHistoryRequest } from '../../shared/league-api/league-api-dtos';

// Raw historical components only. No market values, prospect ranks or lineup projections.
const categories = {
  R: ['runs'], HR: ['home_runs'], RBI: ['rbi'], NSB: ['stolen_bases', 'caught_stealing'],
  AVG: ['hits', 'at_bats'], TB: ['total_bases'], BB: ['walks'],
  K: ['strike_outs'], 'SV+H': ['saves', 'holds', 'blown_saves'], ERA: ['earned_runs', 'outs'],
  WHIP: ['hits_allowed', 'walks_allowed', 'outs'], BAA: ['hits_allowed', 'opponent_at_bats'],
} as const;
type Category = keyof typeof categories;
const keys = Object.keys(categories) as Category[];
const pitching = new Set<Category>(['K','SV+H','ERA','WHIP','BAA']);
const roleOf = (k: Category) => pitching.has(k) ? 'PITCHER' : 'HITTER';
const fields = (role: string) => new Set(keys.filter(k => roleOf(k) === role).flatMap(k => [...categories[k]]));

function requireHistory(valid: boolean): asserts valid {
  if (!valid) throw new Error('History does not match the requested roster snapshot, identities or seasons.');
}

export function validateHistory(dto: TradeHistoryDto, request: TradeHistoryRequest, source: SeasonRosters) {
  const { teamA, teamB, snapshotId, from, through } = request;
  const teams = [teamA,teamB];
  const rosters = source.rosters.filter(r => teams.includes(r.teamId));
  requireHistory(!!snapshotId && teamA !== teamB && rosters.length === 2 &&
    new Set(rosters.map(r => r.teamId)).size === 2 && dto.leagueId === source.league.id &&
    dto.rosterSeason === source.season?.year && dto.snapshotId === snapshotId &&
    dto.schemaVersion === 1 && dto.categoryVersion === 1 && dto.teamIds.length === 2 &&
    teams.every(t => dto.teamIds.includes(t)) && rosters.every(r => r.snapshotId === snapshotId &&
      r.season === dto.rosterSeason && r.observedOn === dto.observedOn &&
      Date.parse(r.importedAt) === Date.parse(dto.importedAt)));
  requireHistory(from >= 2023 && through <= 2026 && through >= from && dto.seasons.length === through-from+1);
  dto.seasons.forEach((s,i) => requireHistory(s.year === from+i && (s.status === 'AVAILABLE'
    ? !!s.observationId && !!s.exportVersion && !!s.observedAt
    : s.status === 'NO_OBSERVATION' && s.observationId === null && s.exportVersion === null && s.observedAt === null)));
  const expected = new Map<string, {owner: string; player: string; role: string}>();
  for (const roster of rosters) for (const p of roster.entries) {
    requireHistory(!expected.has(p.assetId));
    expected.set(p.assetId, {owner: roster.teamId, player: p.playerId, role: p.role});
  }
  for (const asset of dto.assets) {
    const match = expected.get(asset.assetId);
    requireHistory(!!match && match.owner === asset.ownerTeamId && match.player === asset.playerId &&
      match.role === asset.role && asset.lines.length === dto.seasons.length);
    expected.delete(asset.assetId);
    const names = fields(asset.role);
    asset.lines.forEach((line,i) => {
      const absent = new Set(line.missingFields);
      requireHistory(line.year === dto.seasons[i].year && absent.size === line.missingFields.length &&
        Object.keys(line.stats).length === names.size);
      for (const name of names) {
        const v = line.stats[name];
        requireHistory(v === null ? absent.has(name) : Number.isSafeInteger(v) && v >= 0 && !absent.has(name));
      }
      requireHistory([...absent].every(name => Object.hasOwn(line.stats,name)) &&
        (dto.seasons[i].status === 'NO_OBSERVATION' ? line.status === 'NO_OBSERVATION' && absent.size === names.size
          : line.status === 'AVAILABLE' ? !absent.size : line.status === 'PARTIAL' ? absent.size > 0
          : ['NO_ROLE_STATS','UNRESOLVED_IDENTITY'].includes(line.status) && absent.size === names.size));
    });
  }
  requireHistory(expected.size === 0);
  return dto;
}

// One explicit read for a pair. A 409 invalidates LeagueApi's roster cache.
// The caller must reload and revalidate selections before requesting a new snapshot.
export async function loadTradeHistory(api: Pick<LeagueApi,'seasonRosters'|'tradeHistory'>, query: TradeHistoryRequest) {
  const source = await api.seasonRosters();
  requireHistory([query.teamA,query.teamB].every(id => source.rosters.some(r =>
    r.teamId === id && r.snapshotId === query.snapshotId)));
  return validateHistory(await api.tradeHistory(query), query, source);
}

function ratio(n: number, d: number) { return d === 0 ? null : n / d; }

function measure(k: Category, assets: TradeHistoryAsset[], year: number) {
  const relevant = assets.filter(a => a.role === roleOf(k));
  const names = categories[k];
  const sums = names.map(() => 0);
  let covered = 0;
  for (const asset of relevant) {
    const stats = asset.lines.find(l => l.year === year)?.stats;
    if (!stats || names.some(name => stats[name] == null)) continue;
    covered++;
    names.forEach((name,i) => sums[i] += stats[name]!);
  }
  const [a,b,c] = sums;
  let value: number | null = covered ? a : null;
  if (covered) switch (k) {
    case 'NSB': value = a-b; break;
    case 'SV+H': value = a+b-c; break;
    case 'ERA': value = ratio(27*a,b); break;
    case 'WHIP': value = ratio(3*(a+b),c); break;
    case 'AVG': case 'BAA': value = ratio(a,b); break;
  }
  return { value, covered, eligible: relevant.length };
}

// Keys are outgoing fantasy asset UUIDs grouped by current owner. Picks never enter this input.
export function compareHistory(dto: TradeHistoryDto, outgoing: ReadonlyMap<string, readonly string[]>) {
  const byId = new Map(dto.assets.map(a => [a.assetId,a]));
  const sent = new Set<string>();
  for (const [team,ids] of outgoing) {
    requireHistory(dto.teamIds.includes(team));
    for (const id of ids) {
      requireHistory(!sent.has(id) && byId.get(id)?.ownerTeamId === team);
      sent.add(id);
    }
  }
  return dto.teamIds.map(teamId => {
    const before = dto.assets.filter(a => a.ownerTeamId === teamId);
    const after = dto.assets.filter(a => (a.ownerTeamId === teamId) !== sent.has(a.assetId));
    return { teamId, seasons: dto.seasons.map(({year}) => ({
      year, categories: keys.map(category => {
        const prior = measure(category,before,year);
        const next = measure(category,after,year);
        return { category, before: prior, after: next,
          delta: prior.value == null || next.value == null ? null : next.value-prior.value,
          lowerIsBetter: ['ERA','WHIP','BAA'].includes(category) };
      }),
    })) };
  });
}
