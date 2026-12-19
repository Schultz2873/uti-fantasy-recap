import {test} from 'node:test';
import assert from 'node:assert/strict';
import {alternatives, replaceDrop, hypotheticalPlan, toggleDrop, destinationOf, rosterGrade, marketComparison, evaluateRoster, initialPlan, packageScore} from './roster-impact.ts';
import {valueGrades} from './trade-grades.ts';

const fixture = (assetId,dynastyValue,extra={})=>({
  name:assetId,assetId,teamId:'a',snapshotId:'s',role:'HITTER',
  dynastyValue,rosterPosition:'OF',rosterStatus:'RESERVE', ...extra,
});
const pick={assetType:'draftPick',dynastyValue:45};
const swap=(before,sends,receives)=>({teamId:'a',before,sends,receives:receives.map(p=>({...p,teamId:'b'}))});
const full=(eligible=[])=>({...initialPlan(),eligible});
const fill=(group,n=30)=>[...group,...Array.from({length:n-group.length},(_,i)=>fixture('other'+i,30,{rosterPosition:'SS'}))];
const mike=fixture('Trout',45.43),may=fixture('May',28.91),unrated=fixture('unknown',null);
const cam=fixture('Schlittler',83.09),yordan=fixture('Alvarez',79.46);
const deal=swap([mike,may,unrated],[mike],[cam,yordan]);

test('Schlittler consolidation and Trout regression grade the market independently of extra slots',()=>{
  const four=[22.40,23.43,34.90,35.05].map((v,i)=>fixture('p'+i,v));
  const market=valueGrades(packageScore(four),packageScore([cam]),true);
  assert.deepEqual([market.net,market.sideA,market.sideB],[13.35,'A','B−']);
  const other=valueGrades(packageScore([mike]),packageScore([cam,yordan]),true);
  assert.deepEqual([other.net,other.sideA,other.sideB],[79.93,'A+','F']);
  const dixon=evaluateRoster(swap(fill([cam,mike,may]),[cam],four),full());
  assert.equal(dixon.groups[0].required,3);
  assert.equal(dixon.impact,null);
  assert.equal(dixon.market,-market.net);
});

test('an opening prevents cuts, full capacity requires verified retained candidates only',()=>{
  const open=evaluateRoster(deal,initialPlan());
  assert.equal(open.groups[0].required,0);
  assert.equal(open.impact,open.market);
  assert.equal(open.afterCoverage.value,null);
  assert.equal(open.afterCoverage.ratedScore,packageScore([may,cam,yordan]));
  assert.deepEqual(open.depth,[{slot:'OF',prior:3,next:4}]);
  assert.deepEqual(open.after.map(p=>p.assetId),['May','unknown','Schlittler','Alvarez']);
  const atCapacity={...deal,before:fill(deal.before)};
  for (const ids of [[],['Trout','Schlittler','unknown']]) {
    const result=evaluateRoster(atCapacity,full(ids));
    assert.equal(result.impact,null);
    assert.deepEqual(result.cuts,[]);
  }
  const result=evaluateRoster(atCapacity,full(['May','May']));
  assert.deepEqual(result.cuts,[may]);
  assert.equal(result.after.length,30);
  assert.equal(result.combined,packageScore([mike,may]));
  assert.equal(result.impact,Number((result.receivedScore-result.combined).toFixed(2)));
  assert.equal(result.cost,Number((result.market-result.impact).toFixed(2)));
  assert.notEqual(result.cost,may.dynastyValue);
});

test('protects prospect upside and scarce positions with a verified override',()=>{
  const prospect=fixture('young',10,{prospectRank:5});
  const catcher=fixture('C',13,{rosterPosition:'C'});
  const exchange=swap(fill([prospect,catcher,may]),[pick],[cam]);
  const plan=full(['young','C','May']);
  assert.deepEqual(evaluateRoster(exchange,plan).cuts,[may]);
  assert.deepEqual(evaluateRoster(exchange,{...plan,overrides:['young']}).cuts,[prospect]);
  assert.deepEqual(evaluateRoster(exchange,{...full(),overrides:['young']}).cuts,[]);
});

test('minors and IL stay separate even for equal-sized swaps and unresolved eligibility',()=>{
  const il=fixture('IL',9,{rosterStatus:'INJURED_RESERVE'});
  const minor=fixture('minor',16,{rosterStatus:'MINORS'});
  const exchange=swap([mike,il,minor],[mike],[{...il,assetId:'new'}]);
  const plan=full(['IL','minor']);
  const pending=evaluateRoster(exchange,plan);
  assert.equal(pending.impact,null);
  assert.equal(pending.unplaced.length,1);
  plan.assigned.new='il';
  assert.equal(evaluateRoster(exchange,plan).groups[2].required,0);
  plan.assigned.new='regular';
  assert.deepEqual(evaluateRoster(exchange,plan).cuts,[]);
  const farm=swap([mike,il,minor],[mike],[{...minor,assetId:'newMinor'}]);
  assert.equal(evaluateRoster(farm,plan).impact,null);
  plan.assigned.newMinor='minors';
  assert.equal(evaluateRoster(farm,plan).groups[1].required,0);
  const farmFull={...farm,before:[...farm.before,...Array.from({length:6},(_,i)=>({...minor,assetId:'farm'+i}))]};
  assert.deepEqual(evaluateRoster(farmFull,plan).cuts,[minor]);
  assert.equal(evaluateRoster(swap([mike],[pick],[fixture('gap',30,{rosterStatus:'OTHER'})]),plan).impact,null);
});

test('fixed regular cap, picks consume no slots and duplicate cuts cannot recur',()=>{
  const picks=swap([mike,may,cam],[pick],[pick,pick]);
  assert.equal(evaluateRoster(picks,full()).after.length,3);
  const plan=full(['May','Schlittler','May']);
  const exchange=swap(fill([mike,may,cam]),[mike],[fixture('x',30),fixture('y',40),fixture('z',50)]);
  const res=evaluateRoster(exchange,plan);
  assert.equal(new Set(res.cuts).size,2);
  assert.equal(res.combined,packageScore([mike,may,cam]));
  const over=evaluateRoster({...exchange,before:fill([mike,may,cam],31)},plan);
  assert.equal(over.groups[0].priorExcess,1);
  assert.equal(over.groups[0].required,3);
  assert.equal(over.impact,null);
});

test('split role assets move independently and static or stale rosters fail closed',()=>{
  const h=fixture('H',45,{playerId:'same'}),p=fixture('P',50,{playerId:'same',role:'PITCHER'});
  const exchange=swap([h,p],[p],[pick]);
  assert.deepEqual(evaluateRoster(exchange,full()).after,[h]);
  assert.equal(evaluateRoster({...exchange,before:[]},full()),null);
  assert.equal(evaluateRoster(swap([h],[h],[{...cam,snapshotId:'old'}]),full()),null);
  assert.equal(evaluateRoster(swap([h],[h],[h]),full()),null);
});

test('real 30-player limit uses open regular slots first and cannot be overridden',()=>{
  const plan={...full(['May']),limits:{regular:99}};
  for (const n of [28,29,30]) {
    const r=evaluateRoster({...deal,before:fill(deal.before,n)},plan);
    assert.equal(r.regular.open,30-n);
    assert.equal(r.regular.next,n+1);
    assert.equal(r.regular.required,n===30?1:0);
    assert.equal(r.cuts.length,r.regular.required);
    assert.equal(r.regular.final,Math.min(n+1,30));
  }
});

test('minor exemption requires confirmation and frees no regular spot on departure',()=>{
  const farm=fixture('farm',15,{rosterStatus:'MINORS'});
  const plan=full(['May']);
  const r=evaluateRoster(swap([...fill([may]),farm],[farm],[cam]),plan);
  assert.equal(r.regular.required,1);
  assert.deepEqual(r.cuts,[may]);
  const reverse=swap(fill([may]),[pick],[farm]);
  const pending=evaluateRoster(reverse,plan);
  assert.equal(pending.impact,null);
  assert.deepEqual(pending.cuts,[]);
  plan.assigned.farm='regular';
  assert.equal(evaluateRoster(reverse,plan).regular.required,1);
  plan.assigned.farm='minors';
  assert.equal(evaluateRoster(reverse,plan).regular.required,0);
});

test('override changes adjusted value once while the market value stays fixed',()=>{
  const r={...deal,before:fill([...deal.before,fixture('second',42)])};
  const plan=full(['May','second']);
  const a=evaluateRoster(r,plan);
  const b=evaluateRoster(r,{...plan,overrides:['second']});
  assert.equal(a.market,b.market);
  assert.notEqual(a.impact,b.impact);
  assert.equal(b.regular.final,30);
  assert.equal(b.impact,Number((b.market-b.cost).toFixed(2)));
});

test('six IL slots require a verified IL cut or an alternative regular placement',()=>{
  const injured=Array.from({length:6},(_,i)=>fixture('il'+i,12,{rosterStatus:'INJURED_RESERVE'}));
  const before=[...fill([may]),...injured];
  const incoming={...injured[0],assetId:'new'};
  const trade=swap(before,[pick],[incoming]);
  const plan=full(['May']);
  assert.equal(evaluateRoster(trade,plan).resolved,false);
  plan.assigned.new='il';
  assert.equal(evaluateRoster(trade,plan).impact,null);
  plan.eligible.push('il0');
  const result=evaluateRoster(trade,plan);
  assert.deepEqual(result.groups.map(g=>[g.limit,g.required,g.final]),[[30,0,30],[7,0,0],[6,1,6]]);
  assert.deepEqual(result.cuts,[injured[0]]);
  assert.equal(result.combined,packageScore([pick,injured[0]]));
  assert.deepEqual(evaluateRoster(swap(before,[injured[1]],[incoming]),plan).cuts,[]);
  plan.assigned.new='regular';
  assert.deepEqual(evaluateRoster(trade,plan).cuts,[may]);
});

test('unused IL cannot absorb regular or minor overflow and prospect rank grants no exemption',()=>{
  const minors=Array.from({length:7},(_,i)=>fixture('farm'+i,11,{rosterStatus:'MINORS'}));
  const trade=swap([...fill([may]),...minors],[pick],[{...cam,prospectRank:1}]);
  const plan=full(['May','farm0']);
  assert.deepEqual(evaluateRoster(trade,plan).cuts,[may]);
  plan.assigned.Schlittler='minors';
  const result=evaluateRoster(trade,plan);
  assert.deepEqual(result.groups.map(g=>g.required),[0,1,0]);
  assert.deepEqual(result.cuts,[minors[0]]);
});

test('market descriptors and owner grades use different thresholds with inclusive boundaries',()=>{
  const assess=(sent,received)=>rosterGrade(evaluateRoster(swap([mike],[{...mike,dynastyValue:sent}],[{...cam,dynastyValue:received}]),full()));
  for(const [gap,gain,loss] of [[0,'B','B'],[5,'B','B'],[5.01,'B+','B−'],[10,'B+','B−'],
    [20,'A−','C+'],[30,'A','C'],[45,'A+','D'],[45.01,'A+','F'],[100,'A+','F']]){
    assert.equal(assess(100-gap,100),gain);
    assert.equal(assess(100,100-gap),loss);
  }
  assert.equal(assess(0,0),null);
  assert.equal(marketComparison(0,0),null);
  assert.equal(marketComparison(null,5),null);
  assert.equal(marketComparison(95,100).label,'Balanced');
  assert.equal(marketComparison(85,100).label,'Slightly uneven');
  assert.equal(marketComparison(84.99,100).label,'Significantly uneven');
});

test('Alvarez trade needs placement and explicit confirmation of every required cut',()=>{
  const incoming=[22.4,27.1,31.94,23.43,34.9].map((v,i)=>fixture('incoming'+i,v,
    i===2?{rosterStatus:'INJURED_RESERVE'}:{}));
  const drops=[25,29,30,33].map((v,i)=>fixture('drop'+i,v));
  const trade=swap(fill([yordan,...drops]),[yordan],incoming);
  const plan=full(drops.map(p=>p.assetId));
  assert.equal(rosterGrade(evaluateRoster(trade,plan),true),null);
  plan.assigned.incoming2='regular';
  const result=evaluateRoster(trade,plan);
  assert.equal(result.receivedScore,77.11);
  assert.equal(marketComparison(result.receivedScore,result.sentScore).label,'Balanced');
  assert.equal(result.cuts.length,4);
  assert.equal(rosterGrade(result),null);
  assert.equal(rosterGrade(result,true),'D');
  assert.equal(rosterGrade(evaluateRoster({...trade,before:trade.before.slice(0,26)},plan)),'B');
  plan.eligible.pop();
  assert.equal(rosterGrade(evaluateRoster(trade,plan),true),null);
  assert.equal(rosterGrade(null,true),null);
});

test('automatic cuts exclude known locks and missing prices and protect upside and depth',()=>{
  const locked=fixture('locked',1,{dropEligible:false});
  const prospect=fixture('prospect',2,{prospectRank:4});
  const catcher=fixture('catcher',3,{rosterPosition:'C'});
  const spare=fixture('spare',10);
  const plan=hypotheticalPlan();
  const trade=swap(fill([locked,unrated,prospect,catcher,spare,may]),[pick],[cam]);
  const a=evaluateRoster(trade,plan);
  assert.deepEqual(a.cuts,[spare]);
  assert.ok(rosterGrade(a,true));
  assert.equal(a.combined,packageScore([pick,spare]));
  for(const p of [locked,unrated,cam]) assert.equal(toggleDrop(plan,a.regular,p.assetId),plan);
  const replace=toggleDrop(plan,a.regular,may.assetId);
  const b=evaluateRoster(trade,replace);
  assert.deepEqual(b.cuts,[may]);
  assert.notEqual(b.impact,a.impact);
  const incomplete=evaluateRoster(trade,toggleDrop(replace,b.regular,may.assetId));
  assert.equal(incomplete.impact,null);
  assert.equal(rosterGrade(incomplete,true),null);
  const blocked=evaluateRoster({...trade,before:trade.before.map(p=>({...p,dropEligible:false}))},plan);
  assert.equal(blocked.impact,null);
  assert.equal(evaluateRoster({...trade,receives:[{...cam,teamId:'b',dynastyValue:null}]},plan).impact,null);
});

test('hypothetical incoming placement defaults to regular unless special assignment is verified',()=>{
  for(const [rosterStatus,key,field] of [['MINORS','minors','minorEligible'],['INJURED_RESERVE','il','ilEligible']]){
    const incoming=fixture('special',40,{rosterStatus});
    const plan=hypotheticalPlan();
    assert.equal(destinationOf(incoming,plan),'regular');
    assert.equal(destinationOf({...incoming,[field]:true},plan),key);
    plan.assigned.special=key;
    assert.equal(destinationOf(incoming,plan),key);
    assert.equal(destinationOf({...incoming,[field]:false},plan),'regular');
  }
});

test('hypothetical edits are limited to the affected pool and open space prevents cuts',()=>{
  const plan=hypotheticalPlan();
  const injured=Array.from({length:6},(_,i)=>fixture('il'+i,12+i,{rosterStatus:'INJURED_RESERVE'}));
  const trade=swap([may,...injured],[pick],[{...cam,rosterStatus:'INJURED_RESERVE',ilEligible:true}]);
  const result=evaluateRoster(trade,plan);
  assert.deepEqual(result.cuts,[injured[0]]);
  assert.equal(toggleDrop(plan,result.groups[2],may.assetId),plan);
  assert.deepEqual(evaluateRoster({...trade,before:[may]},plan).cuts,[]);
  assert.deepEqual(evaluateRoster(swap([may],[pick],[pick]),plan).cuts,[]);
});

test('inline replacement edits one slot, preserving package scores and filtering candidates',()=>{
  const cheap=fixture('cheap',8), other=fixture('other',10), locked=fixture('locked',1,{dropEligible:false});
  const trade=swap(fill([cheap,other,may,locked,unrated,mike]),[mike],[cam,yordan,fixture('third',15)]);
  const plan=hypotheticalPlan();
  const a=evaluateRoster(trade,plan);
  assert.deepEqual(a.cuts,[cheap,other]);
  const pool=alternatives(a.regular);
  assert.ok(pool.includes(may));
  for (const p of [locked,unrated,mike,cam,yordan,cheap,other]) {
    assert.ok(!pool.some(q=>q.assetId===p.assetId));
    assert.equal(replaceDrop(plan,a.regular,'cheap',p.assetId),plan);
  }
  assert.equal(replaceDrop(plan,a.regular,'missing','May'),plan);
  const changed=replaceDrop(plan,a.regular,'cheap','May');
  const b=evaluateRoster(trade,changed);
  assert.deepEqual(b.cuts,[may,other]);
  assert.ok(alternatives(b.regular).includes(cheap));
  assert.equal(b.market,a.market);
  assert.notEqual(b.impact,a.impact);
});
