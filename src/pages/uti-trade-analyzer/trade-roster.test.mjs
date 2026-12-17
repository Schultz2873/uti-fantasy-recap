import test from 'node:test';
import assert from 'node:assert/strict';
import { players } from '../../../data/players.js';
import { fantraxPlayerScores } from '../../../data/fantrax-player-scores.js';
import { fantraxHQRankings } from '../../../data/fantraxhq-rankings.js';
import { applyExportScore } from '../../../scripts/fantrax/fantrax-player-scores.mjs';
import { buildDynastyOutlook, withScoreMode } from '../../../scripts/player-values/dynasty-outlook.mjs';
import { baseballTier, isTop100Prospect } from '../../domain/trades/baseball-tiers.mjs';
import { comparePackages, replacementScore } from '../../domain/trades/trade-package-values.mjs';
import { databaseRoster } from './trade-roster.ts';
import { buildDraftPicks, canSelect, getPlayerKey, getFairness, getGrade, getRiskSummaryForPlayers,
  getFitScoreForPlayers, getCategoryImpactDiffs, matchesAsset, rosterAssets, TEAM_NAMES } from './trade-analyzer-model.ts';

const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
function fixture() {
  const season = { year: 2027, id: id(99) };
  const teams = TEAM_NAMES.map((displayName, n) => ({ id: id(n), season: 2027, seasonId: season.id, displayName }));
  const rosters = teams.map((team, n) => ({
    teamId: team.id, teamName: team.displayName, season: 2027, snapshotId: id(80), observedOn: '2026-12-15',
    entries: [{ name: 'Unrated', position: 'OF', status: 'MINORS', assetId: id(10+n),
      role: 'HITTER', playerId: id(30+n), mlbId: null, fantraxPlayerIds: [] }],
  }));
  return { season, teams, rosters };
}
const lookup = name => players.find(p => p.name === name);
const rating = (p, mode = 'dynasty') => withScoreMode(buildDynastyOutlook(applyExportScore(p, fantraxPlayerScores)), mode);
const build = (source, catalog = players, rankings = []) =>
  databaseRoster(source, catalog, rankings, fantraxHQRankings.players);
function put(source, n, name, mlbId, role = 'HITTER') {
  const score = fantraxPlayerScores.players.find(p => p.name === name && p.role === role.toLowerCase());
  Object.assign(source.rosters[n].entries[0], { name, role, mlbId, fantraxPlayerIds: score ? [score.id] : [] });
}

test('legacy score inputs, uneven package math and mode-specific values survive UUID selection', () => {
  const s = fixture();
  const names = ['Juan Soto', 'Jackson Chourio', 'Bobby Witt Jr.'];
  names.forEach((name, i) => put(s, i, name, lookup(name).mlbId));
  s.rosters[0].entries.push(s.rosters[1].entries[0]);
  s.rosters[1].entries = [fixture().rosters[0].entries[0]];
  s.rosters[1].entries[0].assetId = id(65);
  const current = build(s).players.filter(p => p.assetId && p.mlbId);
  for (const mode of ['dynasty', 'performance']) {
    const old = names.map(name => rating(lookup(name), mode));
    const now = names.map(name => rating(current.find(p => p.name === name), mode));
    const compare = a => comparePackages(a.slice(0,2), a.slice(2), 41.32, true);
    assert.deepEqual(compare(now), compare(old));
    assert.deepEqual(now.map(p => p.dynastyValue), old.map(p => p.dynastyValue));
    assert.equal(now[0].dynastyValue, mode === 'dynasty' ? 96.09 : 75.02);
    if (mode === 'dynasty') {
      assert.equal(compare(now).a, 137.05);
      assert.equal(compare(now).b, 94.41);
      assert.equal(compare(now).rawA, 178.37);
    }
  }
});

test('team fit, category edge, grades, risk, prospects and hypothetical picks keep legacy semantics', () => {
  const s = fixture();
  put(s, 0, 'Franklin Arias', 808265);
  const result = build(s, players, [{ rank: 2, player: 'Franklin Arias', position: 'SS' }]);
  const prospect = rating(result.players[0]);
  assert.equal(prospect.dynastyValue, 58);
  assert.equal(prospect.performanceScore, null);
  assert.equal(baseballTier(prospect, 'dynasty'), 'Blue-Chip Prospect');
  const picks = buildDraftPicks(result.teams);
  assert.equal(new Set(picks.map(getPlayerKey)).size, 100);
  assert.equal(picks[0].dynastyValue, buildDraftPicks()[0].dynastyValue);
  assert.equal(picks[0].teamId, id(0));
  const risk = getRiskSummaryForPlayers([prospect,picks[0]], isTop100Prospect);
  assert.deepEqual([risk.prospects,risk.picks,risk.risk], [1,1,prospect.riskPenalty]);
  const p = {categoryScores:{AVG:85,NSB:90,NS:80}};
  assert.equal(getGrade(getFitScoreForPlayers([p,picks[0]],'Gunnarrhea')), 'A');
  assert.equal(getCategoryImpactDiffs([], [p])[0].diff, 90);
  assert.equal(getFairness(100,95).label, 'Similar estimated value');
  assert.equal(replacementScore([]), null);
  assert.equal(comparePackages([prospect,picks[0]], [prospect], 40).extraSlots, 0);
});

test('two-way identities retain role-specific scores across different owners and identical names', () => {
  const s = fixture();
  put(s,0,'Shohei Ohtani-H',660271);
  put(s,1,'Shohei Ohtani-P',660271,'PITCHER');
  for (const r of s.rosters.slice(0,2)) Object.assign(r.entries[0],{ name:'Shohei Ohtani', playerId:id(30) });
  const [h,p] = build(s).players;
  assert.equal(h.playerId,p.playerId);
  assert.notEqual(getPlayerKey(h),getPlayerKey(p));
  assert.equal(rating(h).performanceScore,80.31);
  assert.equal(rating(p).performanceScore,83.82);
  assert.equal(rating(p).dynastyValue,null);
  assert.equal(rating({...p,fantraxPlayerIds:h.fantraxPlayerIds}).performanceScore,null);
  assert.equal(rating({...h,fantraxPlayerIds:[]}).performanceScore,null);
});

test('ownership, stale objects, duplicates and missing identifiers are handled by asset key', () => {
  const data = build(fixture(), []);
  const [a,b] = data.players;
  const index = new Map(data.players.map(p=>[getPlayerKey(p),p]));
  assert.equal(index.size,10);
  assert.equal(getPlayerKey(a),a.assetId);
  assert.equal(matchesAsset(a,a.assetId.replaceAll('-','')),true);
  assert.deepEqual(rosterAssets(data.players,id(1)),[b]);
  assert.ok(canSelect(a,id(0),index,[]));
  assert.ok(!canSelect(a,id(1),index,[]));
  assert.ok(!canSelect(a,id(0),index,[a.assetId]));
  assert.ok(!canSelect({...a,snapshotId:id(81)},id(0),index,[]));
  assert.equal(rating(a).dynastyValue,null);
  assert.deepEqual(a.fantraxPlayerIds,[]);
});

test('empty rosters stay empty and split snapshots or duplicate IDs fail atomically', () => {
  assert.deepEqual(build({...fixture(),teams:[],rosters:[]}).players,[]);
  for(const mutate of [
    s=>s.rosters.pop(), s=>s.rosters[0].snapshotId=id(88), s=>s.rosters[2].entries=[],
    s=>s.rosters[0].teamId=id(1), s=>s.rosters[1].entries[0].assetId=id(10),
    s=>s.rosters[0].observedOn='2026-12-01', s=>s.rosters[0].season=2026,
  ]) {
    const s=fixture(); mutate(s);
    assert.throws(()=>build(s), /inconsistent/);
  }
});

test('ambiguous valuations stay unlinked and pitcher never inherits catcher categories', () => {
  const s=fixture();
  put(s,0,'Juan Soto',665742);
  put(s,1,'Elmer Rodriguez',695684,'PITCHER');
  s.rosters[1].entries[0].mlbTeam='NYY';
  const [a,b] = build(s,[...players,lookup('Juan Soto')]).players;
  assert.equal(a.identityMatch,'ambiguous');
  assert.equal(a.dynastyRank,undefined);
  assert.equal(rating(a).performanceScore,75.02);
  assert.equal(b.identityMatch,'rank-only');
  assert.equal(b.dynastyRank,223);
  assert.equal(b.categoryScores,undefined);
});
