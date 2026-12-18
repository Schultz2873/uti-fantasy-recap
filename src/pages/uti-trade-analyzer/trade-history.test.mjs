import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareHistory, validateHistory, loadTradeHistory } from './trade-history.ts';

const batting = {runs:2, home_runs:1, rbi:3, stolen_bases:1, caught_stealing:2, hits:1, at_bats:2, total_bases:4, walks:0};
const pitching = {strike_outs:6, saves:4, holds:3, blown_saves:2, earned_runs:5, outs:27,
  hits_allowed:8, walks_allowed:4, opponent_at_bats:36};
function asset(id,team,stats,playerId=id) {
  const missingFields = Object.keys(stats).filter(k => stats[k]===null);
  return {assetId:id, playerId, ownerTeamId:team, role:'hits' in stats?'HITTER':'PITCHER',
    lines:[{year:2026,status:missingFields.length?'PARTIAL':'AVAILABLE',stats,missingFields}]};
}
const time = '2026-12-16T00:00:00Z';
const query = {teamA:'a',teamB:'b',snapshotId:'s',from:2026,through:2026};
const dto = {schemaVersion:1, categoryVersion:1, leagueId:'l', rosterSeason:2027, teamIds:['a','b'],
  snapshotId:'s',observedOn:'2026-12-15',importedAt:time,
  seasons:[{year:2026,status:'AVAILABLE',observedAt:time,exportVersion:2,observationId:'o'}],
  assets:[asset('h','a',batting,'split'),asset('p','a',pitching,'split'),
    asset('h2','a',{...batting,hits:9,at_bats:30}),asset('p2','b',{...pitching,holds:null,outs:0})]};
const source = {league:{id:'l'},season:{year:2027},rosters:dto.teamIds.map(teamId=>({
  teamId,season:2027,snapshotId:'s',observedOn:dto.observedOn,importedAt:time,
  entries:dto.assets.filter(a=>a.ownerTeamId===teamId)}))};
function metrics(input, sent = new Map()) {
  return compareHistory(input,sent).map(t=>Object.fromEntries(t.seasons[0].categories.map(c=>[c.category,c])));
}

test('12 categories use pooled denominators and independent split assets', async () => {
  const data = await loadTradeHistory({seasonRosters:async()=>source,tradeHistory:async()=>dto},query);
  const [a,b] = metrics(data,new Map([['a',['h']],['b',['p2']]]));
  assert.deepEqual(Object.fromEntries(Object.entries(a).map(([k,m])=>[k,m.before.value])),
    { R:4, HR:2, RBI:6, NSB:-2, AVG:10/32, TB:8, BB:0, K:6, 'SV+H':5, ERA:5, WHIP:36/27, BAA:8/36 });
  assert.equal(a.AVG.after.value,.3);
  assert.equal(a.AVG.delta,.3-10/32);
  assert.equal(a.ERA.after.value,10);
  assert.equal(a.WHIP.after.value,72/27);
  assert.equal(a['SV+H'].after.covered,1);
  assert.equal(a['SV+H'].after.eligible,2);
  assert.equal(b.ERA.before.value,null);
  assert.equal(b.AVG.before.value,null);
  assert.equal(b.AVG.after.value,.5);
  assert.equal(b.K.after.value,null);
  assert.equal(b.K.delta,null);
});

test('unknown hits exclude both rate components without suppressing other measured zero counts', () => {
  const d = structuredClone(dto);
  d.assets[0] = asset('h','a',{...batting,hits:null},'split');
  const [a] = metrics(validateHistory(d,query,source));
  assert.equal(a.AVG.before.value,.3);
  assert.equal(a.AVG.before.covered,1);
  assert.equal(a.BB.before.value,0);
  assert.equal(a.BB.before.covered,2);
});

test('missing observations and role gaps never become zeros', () => {
  for (const status of ['NO_OBSERVATION','NO_ROLE_STATS','UNRESOLVED_IDENTITY']) {
    const d = structuredClone(dto);
    if (status==='NO_OBSERVATION') d.seasons[0]={year:2026,status,observationId:null,observedAt:null,exportVersion:null};
    for (const {lines:[line]} of d.assets) {
      line.status=status;
      line.missingFields=Object.keys(line.stats);
      for (const k of line.missingFields) line.stats[k]=null;
    }
    const [a]=metrics(validateHistory(d,query,source));
    assert.ok(Object.values(a).every(m=>m.before.value===null && m.before.covered===0));
  }
});

test('reject stale, duplicate, partial or wrong-role membership and invalid swaps', () => {
  for (const mutate of [d=>d.snapshotId='old',d=>d.assets.pop(),d=>d.assets.push(d.assets[0]),
    d=>d.assets[0].ownerTeamId='b',d=>d.assets[0].role='PITCHER',d=>d.assets[0].lines[0].year=2025,
    d=>d.assets[0].lines[0].stats.at_bats=null,d=>d.seasons[0].observationId=null]) {
    const bad=structuredClone(dto); mutate(bad);
    assert.throws(()=>validateHistory(bad,query,source));
  }
  for (const ids of [['h','h'],['p2'],['pick']]) assert.throws(()=>metrics(dto,new Map([['a',ids]])));
});
