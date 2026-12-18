import { evaluateRoster, initialPlan } from '../../src/pages/uti-trade-analyzer/roster-impact.ts';
// Offline research only. Run with the restored V5 loopback port as the only argument.
import { cases } from './trade-cases.mjs';
import { marketOffer, valueGrades } from '../../src/pages/uti-trade-analyzer/trade-grades.ts';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { players } from '../../data/players.js';
import { fantraxHQRankings } from '../../data/fantraxhq-rankings.js';
import { fantraxPlayerScores } from '../../data/fantrax-player-scores.js';
import { applyExportScore } from '../fantrax/fantrax-player-scores.mjs';
import { buildDynastyOutlook, withScoreMode } from '../player-values/dynasty-outlook.mjs';
import { databaseRoster } from '../../src/pages/uti-trade-analyzer/trade-roster.ts';
import { buildDraftPicks, isDraftPick } from '../../src/pages/uti-trade-analyzer/trade-analyzer-model.ts';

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
assert.equal(new Set(owned.map(p => p.assetId)).size, 397);
const picks = buildDraftPicks(roster.teams);
const byName = name => {
  const matches = owned.filter(p => p.name === name);
  assert.equal(matches.length, 1, name);
  return matches[0];
};
function resolve(text) {
  const side = text.split('/').map(n => {
    if (!n.includes(':')) return byName(n);
    const [owner, round] = n.split(':');
    return picks.find(p => p.fantasyTeam === owner && p.draftYear === 2027 && p.draftRound === Number(round));
  });
  assert.equal(new Set(side.map(p => p.teamId)).size, 1, text);
  assert.equal(new Set(side).size, side.length);
  return side;
}

const additions = [
  ['Kyle Teel/Noah Schultz/Kody Clemens/Lawrence Butler','Cam Schlittler'],
  ['Kyle Teel/Noah Schultz/Kody Clemens/Lawrence Butler','Yordan Alvarez'],
  ['Kyle Teel/Noah Schultz/Jackson Jobe','Cam Schlittler'],
  ['Gunnar Henderson/Kyle Teel','Cam Schlittler'],
  ['Gunnar Henderson/Bryan Woo','Cam Schlittler'],
  ['Gavin Williams/Rafael Devers','Cam Schlittler'],
  ['Michael King/Tyler Glasnow/Freddy Peralta','Cam Schlittler'],
  ['Bryan Woo/Lawrence Butler','Cam Schlittler'],
  ['Ethan Holliday/Caleb Bonemer/Andrew Painter','Konnor Griffin'],
  ['Casey Mize/Matthew Boyd/Andrew Painter/Dustin May','Tarik Skubal'],
  ['Brandon Sproat/Mick Abel/Tommy Edman/Adley Rutschman','Juan Soto'],
  ['Cristopher Sanchez/Adley Rutschman','Juan Soto'],
  ['Bryce Harper/Kyle Schwarber','Aaron Judge'],
  ['Eury Perez/Vladimir Guerrero Jr.','Bobby Witt Jr.'],
  ['Trea Turner/Jose Altuve/Bo Bichette','Junior Caminero'],
  ['Corbin Carroll/Cal Raleigh','Juan Soto'],
  ['Cal Raleigh/Ceddanne Rafaela/Shota Imanaga','Juan Soto'],
  ['Bobby Witt Jr.','Jackson Chourio/Chase Burns'],
  ['Paul Skenes','Kyle Teel/Noah Schultz/Lawrence Butler/Gunnarrhea:1'],
  ['Mike Trout/Andrew Painter/Dustin May','Cam Schlittler/Cal Raleigh'],
];
const exponents = [1,1.2,1.4,1.6,1.8];
const round = n => Math.round(n*100)/100;
const fmt = n => n.toFixed(2);
const models = exponents.map(e=>({
  label:e.toFixed(1), price:p=>round(100*(p.dynastyValue/100)**e)
}));
const roles = ['HITTER','PITCHER'];
const pool = role => current.filter(p => p.fantasyTeam==='Free Agent' && p.mlbId &&
  p.performanceRole===role.toLowerCase() && p.dynastyValue!=null && p.dynastyBreakdown.seasons[0].reliability>0 &&
  !owned.some(q=>q.role===role && String(q.mlbId)===String(p.mlbId)))
  .sort((a,b)=>b.dynastyValue-a.dynastyValue);
const above = [5,10,20].map(depth=>{
  const floor = Object.fromEntries(roles.map(role=>{
    const players=pool(role);
    assert.equal(new Set(players.map(p=>String(p.mlbId))).size,players.length);
    assert.ok(players.length>=depth);
    return [role,players[depth-1].dynastyValue];
  }));
  return {label:'VAR'+depth, floor, price:p=>isDraftPick(p) ? p.dynastyValue :
    round(100*Math.max(0,p.dynastyValue-floor[p.role])/(100-floor[p.role]))};
});
const all = [...models,...above];
function offer(side,model) {
  return marketOffer(side.map(p=>({...p,dynastyValue:p.dynastyValue==null?null:model.price(p)})),true);
}
function compare(a,b,model) {
  const x=offer(a,model),y=offer(b,model);
  const g=valueGrades(x.total,y.total,!x.missing&&!y.missing);
  return {left:x.total,right:y.total,g,grade:g ? g.sideA+'/'+g.sideB : x.missing||y.missing?'Unrated':'No surplus'};
}
const trades = [...cases,...additions].map(([l,r],index)=>{
  const a=resolve(l),b=resolve(r);
  assert.notEqual(a[0].teamId,b[0].teamId);
  const results=all.map(model=>{
    const forward=compare(a,b,model),reverse=compare(b,a,model);
    assert.equal(forward.g?.sideA,reverse.g?.sideB);
    if(forward.g) assert.equal(forward.g.net+reverse.g.net,0);
    return forward;
  });
  for (const side of [a,b]) assert.deepEqual(offer(side,models[0]),marketOffer(side,true));
  return {index:index+1,a,b,label:l.replaceAll('/',' + ')+' vs '+r.replaceAll('/',' + '),results};
});
if (process.argv[3] === '--picks') {
  const { calibrate }= await import('./pick-calibration.mjs');
  calibrate(picks, trades);

} 
assert.equal(cases.length,30);
assert.equal(trades.filter(t=>!t.results[0].g).length,2);
// Baseline regression assertions do not participate in pricing or grading.
const trout=trades[0],example=trades[cases.length];
assert.deepEqual([trout.results[0].left,trout.results[0].right,trout.results[0].grade],[45.43,162.55,'A+/F']);
assert.deepEqual([example.results[0].left,example.results[0].right],[115.78,83.09]);
for (const model of models) {
  assert.equal(model.price({dynastyValue:100}),100);
  assert.equal(model.price({dynastyValue:0}),0);
  for (const trade of trades) for (const side of [trade.a,trade.b]) {
    const total=offer(side,model);
    assert.deepEqual(offer([...side].reverse(),model),total);
  }
}
const out=process.argv[3] === '--picks' ? () => {} : console.log;
out('# Consolidation study | Offline worksheet\n');
out('Read [methods and decision](consolidation.md). All prices come from the same December 15 roster observation and checked-in ratings. The left owner sends the first package. Net is incoming minus outgoing for that owner. Grades are left / right. Picks use owner:round for 2027. VAR means role-specific value above replacement.\n');
out('## Worked comparisons\n');
for (const t of [example,trout]) {
  out('### '+t.label+'\n');
  out('|Method|Left sends|Right sends|Left net|Gap|Grades|');
  out('|---|---:|---:|---:|---:|---|');
  t.results.forEach(({left,right,g,grade},i)=>out('|'+[all[i].label,fmt(left),fmt(right),fmt(g.net),fmt(100*g.gap)+'%',grade].join('|')+'|'));
  out('');
}
out('## Changes versus the current model\n');
out('Only comparisons with a complete original grade enter the counts. A sign change includes a move to or from an exact tie. Close means at most 5% and extreme means over 50%.\n');
out('|Group|Method|Priced|Sign changes|Grade changes|Close|Extreme|');
out('|---|---|---:|---:|---:|---:|---:|');
for (const [name,set] of [['Original',trades.slice(0,cases.length)],['Additional',trades.slice(cases.length)]]) {
  all.forEach(({label},i)=>{
    const valid=set.filter(t=>t.results[0].g&&t.results[i].g);
    const count=f=>valid.filter(t=>f(t.results[i],t.results[0])).length;
    out('|'+[name,label,valid.length,count((x,y)=>Math.sign(x.g.net)!==Math.sign(y.g.net)),
      count((x,y)=>x.grade!==y.grade),count(x=>x.g.gap<=.05),count(x=>x.g.gap>.5)].join('|')+'|');
  });
}
out('\n## Replacement sensitivity\n');
out('|Role|Catalog candidates|5th|10th|20th|Rated roster assets at or below 10th|');
out('|---|---:|---:|---:|---:|---:|');
for (const role of roles) {
  const rated=owned.filter(p=>p.role===role&&p.dynastyValue!=null);
  out('|'+[role,pool(role).length,...above.map(model=>fmt(model.floor[role])),
    rated.filter(p=>above[1].price(p)===0).length+' / '+rated.length].join('|')+'|');
}
for (const [label,methods] of [['Exponent comparison',models],['Replacement comparison',[models[0],...above]]]) {
  out('\n## '+label+'\n');
  out('|#|Packages sent|'+methods.map(m=>m.label+' net and grades').join('|')+'|');
  out('|---|---|'+'---|'.repeat(methods.length));
  for (const t of trades) {
    out('|'+[t.index,t.label,...methods.map(m=>{
      const r=t.results[all.indexOf(m)];
      return (r.g?fmt(r.g.net)+' ':'')+r.grade;
    })].join('|')+'|');
  }
}

// Enumerate real same-owner groups by price band, independent of named examples.
// Each possible bundle and opposing elite is counted once per model.
out('\n## Breadth test\n');
out('For each same-owner bundle, compare against every opposing player priced at 80 or higher. Each cell is the percentage of deals in which the bundle exceeds the single player by more than 5% of the larger package. The final column counts deals per model.\n');
out('|Original individual range|Players|'+all.map(m=>m.label).join('|')+'|Count|');
out('|---|---|'+'---|'.repeat(all.length+1));
function* bundles(group,n,start=0) {
  if (!n) { yield []; return; }
  for (let i=start;i<=group.length-n;i++) {
    for (const rest of bundles(group,n-1,i+1)) yield [group[i],...rest];
  }
}
const prices = new Map(owned.filter(p=>p.dynastyValue!=null).map(p=>[p,all.map(m=>Math.round(m.price(p)*100))]));
const norm=(side,e)=>round(side.reduce((s,p)=>s+p.dynastyValue**e,0)**(1/e));
const normalizedBreadth=[];
const elite = owned.filter(p=>p.dynastyValue>=80);
for (const [low,high,size] of [[20,40,2],[20,40,3],[20,40,4],[40,60,2],[40,60,3],[60,80,2]]) {
  const wins = all.map(()=>0);
  const rootWins = exponents.map(()=>0);
  let count=0;
  for (const team of roster.teams) {
    const targets=elite.filter(p=>p.teamId!==team.id);
    const group=owned.filter(p=>p.teamId===team.id && p.dynastyValue>=low && p.dynastyValue<high);
    for (const pack of bundles(group,size)) {
      const sums=all.map((_,i)=>pack.reduce((s,p)=>s+prices.get(p)[i],0));
      const normalized=exponents.map(e=>Math.round(100*norm(pack,e)));
      count+=targets.length;
      for (const target of targets) {
        const single=prices.get(target);
        normalized.forEach((v,i)=>{ if (95*v>100*single[0]) rootWins[i]++; });
        sums.forEach((v,i)=>{ if (95*v>100*single[i]) wins[i]++; });
      }
    }
  }
  normalizedBreadth.push([low+' to <'+high,size,...rootWins.map(v=>(100*v/count).toFixed(2)+'%'),count]);
  out('|'+[low+' to <'+high,size,...wins.map(v=>(100*v/count).toFixed(1)+'%'),count].join('|')+'|');
}

out('\nSame test using the package root described below.\n');
out('|Original individual range|Players|1.0|1.2|1.4|1.6|1.8|Count|');
out('|---|---|---|---|---|---|---|---|');
for (const row of normalizedBreadth) out('|'+row.join('|')+'|');
out('\n## Preserving the incumbent scale\n');
out('The normalized alternative takes the exponent root after summing powers of unrounded individual prices. Round only the final package total to cents. All single-asset deals keep their original grades. Rows below show left and right package totals, left net and grades.\n');
out('|Case|Exponent|Left|Right|Net|Grades|');
out('|---|---|---:|---:|---:|---|');
for(const t of [example,trout,trades[34],trades[6]]) {
  for(const e of exponents) {
    const a=norm(t.a,e),b=norm(t.b,e),g=valueGrades(a,b,true);
    out('|'+[t.index,e,fmt(a),fmt(b),fmt(g.net),g.sideA+'/'+g.sideB].join('|')+'|');
  }
}
out('\n|Exponent|Additive power changes to one-for-one grades|Root changes to one-for-one grades|Root changes to all grades|Root extreme deals|');
out('|---|---:|---:|---:|---:|');
const valid=trades.filter(t=>t.results[0].g);
const single=valid.filter(t=>t.a.length===1&&t.b.length===1);
for(const [i,e] of exponents.entries()) {
  const score=t=>valueGrades(norm(t.a,e),norm(t.b,e),true);
  const changed=t=>score(t).sideA+'/'+score(t).sideB!==t.results[0].grade;
  assert.equal(single.filter(changed).length,0);
  out('|'+[e,single.filter(t=>t.results[i].grade!==t.results[0].grade).length+' / '+single.length,
    single.filter(changed).length,valid.filter(changed).length,valid.filter(t=>score(t).gap>.5).length].join('|')+'|');
}
out('\n## Normalized package results\n');
out('Signed net to the left sender and grades for both sides. See the exponent table above for full package names.\n');
out('|Case|'+models.map(m=>m.label).join('|')+'|');
out('|---|'+'---|'.repeat(models.length));
for(const t of trades) {
  out('|'+[t.index,...exponents.map(e=>{
    if(!t.results[0].g) return 'Unrated';
    const g=valueGrades(norm(t.a,e),norm(t.b,e),true);
    return fmt(g.net)+' '+g.sideA+'/'+g.sideB;
  })].join('|')+'|');
}

for (const result of trout.results) assert.equal(result.grade,trout.results[0].grade);
for (const e of exponents) {
  const g=valueGrades(norm(trout.a,e),norm(trout.b,e),true);
  assert.equal(g.sideA+'/'+g.sideB,trout.results[0].grade);
}

let assessments=0;
for (const {a,b} of trades) {
  for (const [sends,receives] of [[a,b],[b,a]]) {
    const teamId=sends[0].teamId;
    const before=owned.filter(p=>p.teamId===teamId);
    const result=evaluateRoster({before,sends,receives,teamId},initialPlan());
    assert.ok(result);
    assert.equal(result.cuts.length,0);
    assert.equal(result.market,compare(sends,receives,models[0]).g ?
      round(norm(receives,1.6)-norm(sends,1.6)) : null);
    const expected=[...before.filter(p=>!sends.includes(p)),...receives.filter(p=>!isDraftPick(p))];
    assert.deepEqual(result.after.map(p=>p.assetId),expected.map(p=>p.assetId));
    assert.equal(result.groups.reduce((sum,g)=>sum+g.final,0)+result.unplaced.length,expected.length);
    assert.equal(new Set(result.after.map(p=>p.assetId)).size,expected.length);
    const regular=expected.filter(p=>['ACTIVE','RESERVE'].includes(p.rosterStatus)).length;
    assert.equal(result.regular.required,Math.max(0,regular-30));
    if (result.unknown || result.groups.some(g=>g.required!==0)) assert.equal(result.impact,null);
    assessments++;
  }
}
console.error('Roster assessments verified:',assessments);
