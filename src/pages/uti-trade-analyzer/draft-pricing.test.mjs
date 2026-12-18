import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildDraftPicks, getPlayerKey } from './trade-analyzer-model.ts';
import { packageScore, evaluateRoster, initialPlan } from './roster-impact.ts';

const local = {};
new Function('window',readFileSync(new URL('../../../data/draft-order.js',import.meta.url),'utf8'))(local);
const order = local.UTI_DRAFT_ORDER;
const teams = order.picks.map((name,i)=>({name,id:'team'+i}));
const picks = buildDraftPicks(teams,order);
const first = picks[0];
test('published non-snake slots in every round, 2028 neutral and unknown order neutral',()=>{
  assert.equal(order.season,2027);
  assert.equal(new Set(picks.map(getPlayerKey)).size,100);
  for (const p of picks) {
    const base=[45,28,18,10,6][p.draftRound-1];
    const slot=order.picks.indexOf(p.fantasyTeam)+1;
    assert.equal(p.draftSlot,p.draftYear===2027 ? slot : undefined);
    assert.equal(p.dynastyValue,p.draftYear===2027 ? Math.round(base*(110-20*(slot-1)/9))/100 : base);
  }
  assert.equal(first.dynastyValue,49.5);
  assert.equal(picks[90].dynastyValue,40.5);
  assert.equal(buildDraftPicks(teams,{season:2027,picks:[]})[0].dynastyValue,45);
});
test('confirmed transfer preserves original identity, round and price, leaving other picks alone',()=>{
  const transfer={year:2027,round:1,original:teams[0].name,owner:teams[9].name};
  const moved=buildDraftPicks(teams,{...order,transfers:[transfer]});
  assert.equal(moved[0].teamId,teams[9].id);
  assert.equal(moved[0].originalTeamId,teams[0].id);
  assert.equal(getPlayerKey(moved[0]),getPlayerKey(first));
  assert.equal(moved[0].dynastyValue,49.5);
  assert.deepEqual(moved.slice(1),picks.slice(1));
  assert.equal(new Set(moved.map(getPlayerKey)).size,100);
});
test('pick-only and mixed packages use the nonlinear norm and picks never occupy a spot',()=>{
  const other=picks[90];
  const player={assetId:'a',teamId:'team0',snapshotId:'s',rosterStatus:'ACTIVE',dynastyValue:45.43};
  const trade={teamId:'team0',before:[player],sends:[first],receives:[other]};
  const result=evaluateRoster(trade,initialPlan());
  assert.equal(result.impact,-9);
  assert.deepEqual(result.after,[player]);
  const mixed=evaluateRoster({...trade,sends:[first,player]},initialPlan());
  assert.equal(mixed.combined,packageScore([first,player]));
  assert.equal(mixed.combined,Math.round((49.5**1.6+45.43**1.6)**.625*100)/100);
  assert.equal(mixed.after.length,0);
  assert.equal(mixed.market,mixed.impact);
});
