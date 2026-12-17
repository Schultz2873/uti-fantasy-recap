// Run manually against the December 16 restored V5 backup, never against Railway.
// node scripts/reports/audit-trade-roster.mjs 18086
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { players } from '../../data/players.js';
import { fantraxHQRankings } from '../../data/fantraxhq-rankings.js';
import { fantraxPlayerScores } from '../../data/fantrax-player-scores.js';
import { applyExportScore } from '../fantrax/fantrax-player-scores.mjs';
import { buildDynastyOutlook, withScoreMode } from '../player-values/dynasty-outlook.mjs';
import { databaseRoster } from '../../src/pages/uti-trade-analyzer/trade-roster.ts';
import { canSelect, getPlayerKey, normalizeName } from '../../src/pages/uti-trade-analyzer/trade-analyzer-model.ts';
import { reconcileRosters } from '../../src/domain/trades/trade-rosters.mjs';
import { comparePackages, replacementScore } from '../../src/domain/trades/trade-package-values.mjs';

const port = Number(process.argv[2]);
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, 'Supply the local restore API port');
async function get(path) {
  const response = await fetch(`http://127.0.0.1:${port}/api/v1/${path}`, { redirect: 'error', signal: AbortSignal.timeout(6000) });
  assert.ok(response.ok, 'Loopback API unavailable');
  return response.json();
}
const teams = await get('teams?league=uti&season=2027');
const [season] = await get('seasons?league=uti&season=2027');
assert.equal(teams.length, 10);
const rosters = await Promise.all(teams.map(t => get('teams/' + t.id + '/roster?season=2027')));
assert.equal(rosters[0].observedOn, '2026-12-15');
const local = {};
for (const file of ['data/rosters.js','src/pages/mlb-top-100/players-data.js']) {
  new Function('window', readFileSync(new URL('../../' + file, import.meta.url), 'utf8'))(local);
}
const roster = databaseRoster({ season, teams, rosters }, players, local.TOP_100_PLAYERS, fantraxHQRankings.players);
const rate = p => withScoreMode(buildDynastyOutlook(applyExportScore(p, fantraxPlayerScores)), 'dynasty');
const current = roster.players.map(rate);
const owned = current.filter(p => p.assetId);
const index = new Map(owned.map(p => [getPlayerKey(p), p]));
assert.equal(index.size, 397);
assert.equal(new Set(owned.map(p => p.playerId)).size, 396);
for (const team of rosters) {
  for (const e of team.entries) {
    const p = index.get(e.assetId);
    assert.ok(canSelect(p, team.teamId, index, []));
    assert.ok(!canSelect(p, team.teamId, index, [p.assetId]));
    assert.ok(!canSelect(p, teams.find(t => t.id !== team.teamId).id, index, []));
    for (const k of ['playerId', 'role', 'mlbId', 'fantraxPlayerIds']) assert.deepEqual(p[k], e[k]);
    assert.ok(p.performanceStats, 'Missing Fantrax score record for ' + e.name);
  }
}
const legacy = reconcileRosters(players, local.UTI_ROSTERS).map(rate);
const changed = [];
for (const p of owned) {
  const previous = legacy.filter(q => q.fantasyTeam === p.fantasyTeam && normalizeName(q.name) === normalizeName(p.name));
  assert.equal(previous.length, 1, p.name);
  assert.equal(previous[0].performanceScore, p.performanceScore, p.name);
  if (previous[0].dynastyValue !== p.dynastyValue) changed.push(p.name);
}
// The old owner match used a name-only placeholder for Muncy and missed the
// Jacob Latz catalog alias. Verified MLB IDs recover both expert estimates.
assert.deepEqual(changed.sort(), ['Jake Latz', 'Max Muncy']);
const sample = pool => {
  const find = name => pool.find(p => p.name === name);
  return comparePackages([find('Juan Soto'), find('Jackson Chourio')], [find('Bobby Witt Jr.')], replacementScore(pool), true);
};
assert.deepEqual(sample(current), sample(legacy));
console.log({
  assets: owned.length, matches: Object.fromEntries(['mlb','reviewed','rank-only','unmatched','ambiguous']
    .map(type => [type,owned.filter(p => p.identityMatch === type).length])),
  prospects: owned.filter(p => p.prospectRank).length,
  dynasty: owned.filter(p => p.dynastyValue != null).length,
  performance: owned.filter(p => p.performanceScore != null).length,
  unmatched: owned.filter(p => p.identityMatch === 'unmatched').map(p => p.name),
  changed, sample: sample(current),
});
