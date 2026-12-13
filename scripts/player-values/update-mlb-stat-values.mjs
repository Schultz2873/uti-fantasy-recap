import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { combineSeasons, buildStatRatings, MODEL_VERSION } from './player-stat-model.mjs';

async function request(endpoint) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(`https://statsapi.mlb.com/api/v1/${endpoint}`, {
        headers: { 'User-Agent': 'UTIFantasyRecap/1.0' }, signal: AbortSignal.timeout(30000)
      });
      if (!response.ok) throw new Error(`MLB returned HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise(resolve => setTimeout(resolve, attempt * 2000));
    }
  }
}

export function seasonRows(data, group, { inferZeroQualityStarts = true } = {}) {
  const base = data.stats?.find(row => row.type?.displayName === 'season');
  const advanced = data.stats?.find(row => row.type?.displayName === 'seasonAdvanced');
  if (!base?.splits?.length || base.totalSplits !== base.splits.length) throw new Error(`Incomplete MLB ${group} season`);
  if (group === 'pitching' && (!advanced?.splits?.length || advanced.totalSplits !== advanced.splits.length)) throw new Error('Missing advanced pitching stats for quality starts');
  const extra = new Map((advanced?.splits || []).map(row => [row.player.id, row.stat]));
  const rows = new Map();
  for (const row of base.splits) {
    if (rows.has(row.player.id)) throw new Error('MLB returned duplicate season totals; refusing to double-count traded players');
    const stat = { ...row.stat };
    if (group === 'pitching') {
      stat.qualityStarts = extra.get(row.player.id)?.qualityStarts;
      if (inferZeroQualityStarts && stat.qualityStarts == null && stat.gamesStarted === 0) stat.qualityStarts = 0;
    }
    rows.set(row.player.id, { name: row.player.fullName, stat });
  }
  return rows;
}

export async function main() {
  const now = new Date();
  if (['--export-season', '--export-season-v2'].includes(process.argv[2])) {
    const expanded = process.argv[2] === '--export-season-v2';
    const year = Number(process.argv[3]);
    if (process.argv.length !== 5 || !Number.isInteger(year) || year < (expanded ? 2023 : 2000) || year > now.getUTCFullYear()) {
      throw new Error('Usage: update-mlb-stat-values.mjs --export-season|--export-season-v2 <year> <output.json>');
    }
    return exportSeason(year, process.argv[4], expanded);
  }
  const season = Number(process.env.MLB_STATS_SEASON || (now.getUTCFullYear() - (now.getUTCMonth() < 3 ? 1 : 0)));
  if (!Number.isInteger(season) || season < 2000 || season > now.getUTCFullYear()) throw new Error('Invalid MLB_STATS_SEASON');
  const seasons = [{ season, weight: .6 }, { season: season - 1, weight: .3 }, { season: season - 2, weight: .1 }];
  const records = new Map();
  const people = new Map();
  for (const period of seasons) {
    const roster = await request(`sports/1/players?season=${period.season}`);
    if (!Array.isArray(roster.people) || !roster.people.length) throw new Error('Missing MLB identity data');
    for (const person of roster.people) if (!people.has(person.id)) people.set(person.id, person);
    for (const group of ['hitting', 'pitching']) {
      const data = await request(`stats?stats=season,seasonAdvanced&group=${group}&season=${period.season}&playerPool=ALL&limit=10000&gameType=R&sportIds=1`);
      for (const [id, row] of seasonRows(data, group)) {
        const key = `${id}|${group}`;
        if (!records.has(key)) records.set(key, { id, name: row.name, role: group === 'hitting' ? 'hitter' : 'pitcher', records: {} });
        records.get(key).records[period.season] = row.stat;
      }
    }
  }
  const players = [...records.values()].map(player => ({
    id: player.id, name: people.get(player.id)?.fullName || player.name, birthDate: people.get(player.id)?.birthDate || null,
    role: player.role, stats: combineSeasons(player.records, seasons, player.role)
  })).filter(player => player.role === 'hitter' ? player.stats.plateAppearances >= 100 : player.stats.outs >= 60);
  players.sort((a, b) => a.id - b.id || a.role.localeCompare(b.role));
  const snapshot = { updated: now.toISOString().slice(0, 10), modelVersion: MODEL_VERSION, source: 'MLB Stats API regular-season totals', seasons, players };
  const ratings = buildStatRatings(snapshot);
  if (ratings.size < 100) throw new Error('Too few rated players; existing snapshot kept');
  const output = fileURLToPath(new URL('../../data/mlb-stat-snapshot.js', import.meta.url));
  fs.writeFileSync(output, '// Generated from MLB regular-season statistics. No third-party rankings.\nexport const mlbStatSnapshot = ' + JSON.stringify(snapshot) + ';\n');
  console.log(`Saved ${ratings.size} MLB player-role samples, seasons ${seasons.map(p => p.season).join('/')}.`);
}

const seasonQuery = season => `season=${season}&playerPool=ALL&limit=10000&gameType=R&sportIds=1`;

async function seasonClubs(season) {
  const { teams } = await request(`teams?sportId=1&season=${season}`);
  if (teams?.length !== 30 || new Set(teams.map(team => team.id)).size !== 30
      || teams.some(team => !Number.isSafeInteger(team.id) || !team.name || !team.abbreviation)) {
    throw new Error('Incomplete MLB club directory');
  }
  const clubs = teams.map(({ id, name, abbreviation }) => ({ id, name, abbreviation })).sort((a, b) => a.id - b.id);
  const memberships = { hitting: new Map(), pitching: new Map() };
  // Keep club requests bounded. These splits establish participation only.
  for (let i = 0; i < clubs.length; i += 6) {
    await Promise.all(clubs.slice(i, i + 6).map(async club => {
      const data = await request(`stats?stats=season&group=hitting,pitching&teamId=${club.id}&${seasonQuery(season)}`);
      for (const [group, players] of Object.entries(memberships)) {
        const split = data.stats?.find(block => block.group?.displayName === group);
        if (!split?.splits?.length || split.totalSplits !== split.splits.length) {
          throw new Error(`Incomplete MLB ${group} club splits for ${club.id}`);
        }
        for (const row of split.splits) {
          if (row.team?.id !== club.id) throw new Error(`Unexpected MLB club split for ${club.id}`);
          const id = row.player.id;
          if (!players.has(id)) players.set(id, new Set());
          players.get(id).add(club.id);
        }
      }
    }));
  }
  return { clubs, memberships };
}

function scaledRate(value, decimals) {
  if (value == null || value === '-.--' || value === '-.---') return null;
  const match = /^(\d*)\.(\d+)$/.exec(String(value));
  if (!match || match[2].length > decimals) throw new Error(`Invalid MLB rate: ${value}`);
  return Number(match[1]) * 10 ** decimals + Number(match[2].padEnd(decimals, '0'));
}

async function exportSeason(season, output, expanded) {
  const observedAt = new Date().toISOString();
  const coverage = expanded ? await seasonClubs(season) : null;
  const fields = {
    hitting: ['gamesPlayed', 'plateAppearances', 'atBats', 'hits', 'runs', 'homeRuns', 'rbi',
      'stolenBases', 'caughtStealing', 'totalBases', 'strikeOuts', 'baseOnBalls'],
    pitching: ['gamesPitched', 'gamesStarted', 'atBats', 'hits', 'earnedRuns', 'wins', 'losses',
      'qualityStarts', 'saves', 'blownSaves', 'strikeOuts', 'baseOnBalls'],
  };
  const groups = await Promise.all(Object.entries(fields).map(async ([group, keys]) => {
    const data = await request(`stats?stats=season,seasonAdvanced&group=${group}&season=${season}&playerPool=ALL&limit=10000&gameType=R&sportIds=1`);
    const splits = data.stats?.find(block => block.type?.displayName === 'season')?.splits;
    const sourceRows = new Map(splits?.map((row, order) => [row.player.id, { row, order }]));
    const seasonTotals = seasonRows(data, group, { inferZeroQualityStarts: false });
    if (coverage && [...coverage.memberships[group].keys()].some(id => !seasonTotals.has(id))) {
      throw new Error(`Club splits contain players missing from the ${group} season totals`);
    }
    return Promise.all([...seasonTotals].sort(([a], [b]) => a - b).map(async ([mlbId, { name, stat }]) => {
      const stats = Object.fromEntries(keys.map(key => [key, stat[key] ?? null]));
      if (group === 'pitching') {
        const innings = stat.inningsPitched;
        if (typeof innings !== 'string' || !/^\d+\.[012]$/.test(innings)) throw new Error('Invalid MLB innings notation');
        const [whole, remainder] = innings.split('.').map(Number);
        stats.outs = 3 * whole + remainder;
      }
      if (!coverage) return { mlbId, name, ...stats };
      const { row, order } = sourceRows.get(mlbId);
      const clubsPlayed = coverage.memberships[group].get(mlbId) ?? new Set();
      const noBattingWorkload = group === 'hitting' && stat.plateAppearances === 0;
      // The bulk team-filtered feed can omit traded pitchers. Recover their clubs from year-by-year splits.
      if (!noBattingWorkload && clubsPlayed.size < row.numTeams) {
        if (row.numTeams === 1) {
          clubsPlayed.add(row.team?.id);
        } else {
          const individual = await request(`people/${mlbId}/stats?stats=yearByYear&group=${group}&gameType=R&sportIds=1`);
          for (const split of individual.stats?.[0]?.splits ?? []) {
            if (split.season === String(season) && split.team?.id) clubsPlayed.add(split.team.id);
          }
        }
      }
      const clubIds = [...clubsPlayed].sort((a, b) => a - b);
      if (!coverage.clubs.some(club => club.id === row.team?.id)
          || (!noBattingWorkload && (!clubIds.length || clubIds.length < row.numTeams))) {
        throw new Error(`Unverified MLB club coverage for ${group} player ${mlbId}: ${row.team?.id}, clubs ${clubIds}`);
      }
      const extra = group === 'hitting'
        ? { hitByPitch: stat.hitByPitch ?? null, sacrificeFlies: stat.sacFlies ?? null,
            doubles: stat.doubles ?? null, triples: stat.triples ?? null, averageMilli: scaledRate(stat.avg, 3) }
        : { holds: stat.holds ?? null, eraCenti: scaledRate(stat.era, 2),
            whipMilli: scaledRate(stat.whip, 3), averageAgainstMilli: scaledRate(stat.avg, 3) };
      return { mlbId, name, ...stats, ...extra, displayClubId: row.team.id, sourceOrder: order, clubIds };
    }));
  }));
  const [batting, pitching] = groups;
  fs.writeFileSync(output, JSON.stringify({
    version: expanded ? 2 : 1, source: 'MLB_STATS_API', season, gameType: 'R',
    observedAt: expanded ? observedAt : new Date().toISOString(),
    ...(coverage ? { clubs: coverage.clubs } : {}),
    battingCount: batting.length, pitchingCount: pitching.length, batting, pitching,
  }) + '\n');
  console.log(`Exported ${season}: ${batting.length} batting and ${pitching.length} pitching lines.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
