// Research only. Run consolidation-study.mjs 18086 --picks against the local restore.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DRAFT_PICK_ROUNDS, isDraftPick } from '../../src/pages/uti-trade-analyzer/trade-analyzer-model.ts';
import { packageScore } from '../../src/pages/uti-trade-analyzer/roster-impact.ts';
import { valueGrades } from '../../src/pages/uti-trade-analyzer/trade-grades.ts';

export function calibrate(picks, trades) {
  const local = {};
  new Function('window',readFileSync(new URL('../../data/draft-order.js',import.meta.url),'utf8'))(local);
  const {season,picks:order}=local.UTI_DRAFT_ORDER;
  assert.equal(season,2027);
  assert.equal(new Set(order).size,10);
  assert.equal(order.length,10);
  assert.equal(picks.length,100);
  const price=(p,spread,discount=0)=>{
    const index=order.indexOf(p.fantasyTeam);
    assert.ok(index>=0);
    const base=DRAFT_PICK_ROUNDS.find(r=>r.round===p.draftRound).baseValue;
    const factor=p.draftYear===season ? 1+spread*(1-2*index/9) : 1-discount;
    return Math.round(base*factor*100)/100;
  };
  for(const spread of [0,.1,.15,.2]){
    const values=picks.map(p=>price(p,spread));
    assert.ok(values.every(v=>v>0));
    const sequence=DRAFT_PICK_ROUNDS.flatMap(r=>order.map(team=>price(picks.find(p=>
      p.draftYear===season && p.fantasyTeam===team && p.draftRound===r.round),spread)));
    assert.ok(sequence.every((v,i)=>!i || v<=sequence[i-1]));
  }
  console.log('# Draft pick calibration study\n\nLocal review only. Run node scripts/reports/consolidation-study.mjs 18086 --picks against the December 16 restore.\n');
  console.log('Keep round centers at 45, 28, 18, 10 and 6. Multiply by 1 + spread × (11 − slot) / 9 using the 2027 homepage order, assuming the same original order each round. These are hypothetical picks. Ownership transfers and eligibility of eventual selections are unverified.\n');
  console.log('|2027 original slot|Current first|10%|15%|20%|\n|---|---:|---:|---:|---:|');
  order.forEach((name,i)=>{
    const p=picks.find(p=>p.draftYear===season && p.draftRound===1 && p.fantasyTeam===name);
    console.log('|'+[i+1+' '+name,p.dynastyValue,...[.1,.15,.2].map(s=>price(p,s))].join('|')+'|');
  });
  console.log('\n### Pick trades from the 50 scenarios\n\nFirst team market net and both grades using the local 1.6 package model. Picks occupy no slots.\n\n|Trade|Current|Flat|10%|15%|20%|\n|---|---|---|---|---|---|');
  for(const {a,b,label} of trades.filter(t=>[...t.a,...t.b].some(isDraftPick))){
    const results=[null,0,.1,.15,.2].map(s=>{
      const score=xs=>packageScore(xs.map(p=>s===null || !isDraftPick(p)?p:{...p,dynastyValue:price(p,s)}));
      const x=score(a),y=score(b);
      if(x==null || y==null)return 'Unrated';
      const g=valueGrades(x,y,true);
      return [g.net,g.sideA+'/'+g.sideB].join(' ');
    });
    console.log('|'+[label,...results].join('|')+'|');
  }
  console.log('\n### Unknown 2028 order\n');
  for(const discount of [0,.1,.2]){
    const future=picks.filter(p=>p.draftYear===2028).map(p=>price(p,0,discount));
    assert.equal(new Set(future).size,5);
    console.log('- '+discount*100+'% delay discount gives rounds 1–5 values of '+future.slice(0,5).join(', ')+'.');
  }
  console.log('\nUse 10% as a conservative trial and keep future rounds neutral until the order is known. This preserves round centers without carrying team strength assumptions forward. No completed trade prices or linked draft outcomes were used. The spread, delay discount and round centers still need validation against those records.');
}
