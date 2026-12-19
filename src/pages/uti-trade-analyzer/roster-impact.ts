import type { Player } from './trade-analyzer-data';

// Local experiment. Use the same norm for both sides and for outgoing assets plus cuts.
export const exponent = 1.6;
const round = (n: number) => Math.round(n * 100) / 100;
const rated = (p: Player) => p.dynastyValue != null && Number.isFinite(p.dynastyValue) && p.dynastyValue >= 0;
const player = (p: Player) => p.assetType !== 'draftPick';
export function packageScore(items: Player[]) {
  if (!items.every(rated)) return null;
  return round(items.reduce((sum,p) => sum + p.dynastyValue! ** exponent, 0) ** (1/exponent));
}

export const pools = ['regular','minors','il'] as const;
export type Pool = typeof pools[number];
export const labels = {regular:'Active + reserve', minors:'Minors', il:'IL'};
export type Plan = {
  hypothetical?: boolean;
  edits?: Partial<Record<Pool,string[]>>;
  assigned: Record<string,Pool>;
  eligible: string[];
  overrides: string[];
};
export const regularLimit = 30;
export const minorLimit = 7;
export function initialPlan(): Plan {
  return { assigned:{}, eligible:[], overrides:[] };
}
export function poolOf(p: Player): Pool | undefined {
  switch (p.rosterStatus) {
    case 'ACTIVE': case 'RESERVE': return 'regular';
    case 'MINORS': return 'minors';
    case 'INJURED_RESERVE': return 'il';
    default: return undefined;
  }
}

// A prior IL or minor slot is not evidence of transferable eligibility.
export function destinationOf(p: Player, plan: Plan): Pool | undefined {
  const confirmed = plan.assigned[p.assetId!];
  if (pools.includes(confirmed) && placementAllowed(p,confirmed)) return confirmed;
  if (plan.hypothetical) {
    if (poolOf(p)==='il' && p.ilEligible===true) return 'il';
    if (poolOf(p)==='minors' && p.minorEligible===true) return 'minors';
    return 'regular';
  }
  return poolOf(p) === 'regular' ? 'regular' : undefined;
}

export interface Exchange {
  team: string;
  teamId: string;
  before: Player[];
  sends: Player[];
  receives: Player[];
}

function positions(p: Player) {
  // Use snapshot position labels as coverage evidence, never as drop permission.
  return (p.rosterPosition ?? '').split(/[,/\s]+/).filter(x => x && !['UT','UTIL','BN','IL'].includes(x));
}
function priority(p: Player, remaining: Player[]) {
  const pos = positions(p);
  const depth = pos.length ? Math.min(...pos.map(slot => remaining.filter(q =>
    q.assetId !== p.assetId && q.role === p.role && positions(q).includes(slot)).length)) : null;
  const upside = p.prospectRank != null || p.rosterStatus === 'MINORS' || p.futureTier?.startsWith('prospect');
  return { p, depth, upside, protect: Number(!depth) + Number(!!upside) };
}

function orderedCandidates(candidates: Player[], remaining: Player[]) {
  return candidates.map(p => priority(p,remaining)).sort((a,b) =>
    a.protect - b.protect || a.p.dynastyValue! - b.p.dynastyValue! ||
    (b.depth ?? 0) - (a.depth ?? 0) || (b.p.prospectRank ?? 101) - (a.p.prospectRank ?? 101) ||
    a.p.assetId!.localeCompare(b.p.assetId!));
}

export function evaluateRoster(exchange: Exchange, plan: Plan) {
  const {before, sends, receives, teamId} = exchange;
  const outgoing = sends.filter(player);
  const incoming = receives.filter(player);
  const snapshot = before[0]?.snapshotId;
  const ids = new Set(before.map(p => p.assetId));
  const sent = new Set(outgoing.map(p => p.assetId));
  const incomingIds = new Set(incoming.map(p => p.assetId));
  if (!snapshot || ids.size !== before.length || sent.size !== outgoing.length ||
      incomingIds.size !== incoming.length ||
      before.some(p => !p.assetId || !player(p) || p.snapshotId !== snapshot || p.teamId !== teamId) ||
      outgoing.some(p => !ids.has(p.assetId) || p.teamId !== teamId || p.snapshotId !== snapshot) ||
      incoming.some(p => !p.assetId || !p.teamId || ids.has(p.assetId) || p.snapshotId !== snapshot || p.teamId === teamId)) {
    return null;
  }
  const retained = before.filter(p => !sent.has(p.assetId));
  const projected = [...retained,...incoming];
  const bucket = (p: Player) => incomingIds.has(p.assetId) ? destinationOf(p,plan) : poolOf(p);
  const unplaced = projected.filter(p => !bucket(p));
  const unknown = unplaced.length > 0 || before.some(p => !poolOf(p));
  const cuts: Player[] = [];
  const groups = pools.map(key => {
    const limit = {regular:regularLimit, minors:minorLimit, il:6}[key];
    const prior = before.filter(p => poolOf(p) === key).length;
    const members = projected.filter(p => bucket(p) === key);
    const next = members.length;
    // Confirmed placements give a lower bound while any destination is unresolved.
    const required = Math.max(0,next - limit);
    const options = retained.filter(p => bucket(p) === key);
    const eligible = options.filter(p => p.dropEligible !== false && rated(p) &&
      (plan.hypothetical || plan.eligible.includes(p.assetId!)));
    const edited = plan.edits?.[key];
    const selected: ReturnType<typeof priority>[] = [];
    const remaining = [...members];
    while (selected.length < required) {
      const choices = orderedCandidates(eligible.filter(p => remaining.includes(p) && (!edited || edited.includes(p.assetId!))),remaining);
      if (!choices.length) break;
      const choice = (edited
        ? choices.sort((a,b)=>edited.indexOf(a.p.assetId!)-edited.indexOf(b.p.assetId!))[0]
        : choices.find(c => plan.overrides.includes(c.p.assetId!))) ?? choices[0];
      selected.push(choice);
      remaining.splice(remaining.indexOf(choice.p),1);
      cuts.push(choice.p);
    }
    // Keep selected players visible first, with lower-priced alternatives next.
    const display = [...selected.map(c=>c.p),...orderedCandidates(eligible.filter(p=>remaining.includes(p)),remaining).map(c=>c.p)];
    return {key,limit,prior,next,required,selected,options,eligible:display,final:remaining.length,
      open: Math.max(0,limit-prior),
      openAfter: Math.max(0,limit-remaining.length),
      priorExcess: Math.max(0,prior-limit)};
  });
  const after = projected.filter(p=>!cuts.includes(p));
  const resolved = !unknown && groups.every(g=>g.required === g.selected.length);
  const sentScore = packageScore(sends);
  const receivedScore = packageScore(receives);
  const combined = packageScore([...sends,...cuts]);
  const market = sentScore == null || receivedScore == null ? null : round(receivedScore-sentScore);
  const impact = resolved && receivedScore != null && combined != null ? round(receivedScore-combined) : null;
  const cost = resolved && sentScore != null && combined != null ? round(combined-sentScore) : null;
  function coverage(items: Player[]) {
    const known = items.filter(rated);
    return { rated:known.length, total:items.length, value:packageScore(items),
      ratedScore:known.length ? packageScore(known) : null,
      hitters:items.filter(p=>p.role === 'HITTER').length,
      pitchers:items.filter(p=>p.role === 'PITCHER').length,
      prospects:items.filter(p=>p.prospectRank != null).length };
  }
  const depth = [...new Set([...before,...after].flatMap(positions))].sort().map(slot=>{
    const count = (items: Player[], pool: (p: Player) => Pool | undefined) =>
      items.filter(p=>pool(p)==='regular' && positions(p).includes(slot)).length;
    return {slot,prior:count(before,poolOf),next:count(after,bucket)};
  }).filter(row=>row.prior!==row.next);
  return {groups, regular:groups[0], unplaced, depth, before, incoming, outgoing:before.filter(p=>sent.has(p.assetId)), projected, after, cuts, unknown, resolved,
    priorCoverage:coverage(before), afterCoverage:coverage(after), market, impact, cost, combined, sentScore, receivedScore,
    onlyPicks: !incoming.length && !outgoing.length};
}

// Inclusive upper bounds. Compare integer cents before rounding percentages for display.
export const rosterBands = [
  [5,'B','B'], [10,'B+','B−'], [20,'A−','C+'],
  [30,'A','C'], [45,'A+','D'], [100,'A+','F']
] as const;

export function rosterGrade(a: ReturnType<typeof evaluateRoster>, includeSuggested = false) {
  if (!a?.resolved || a.impact == null || a.combined == null || a.receivedScore == null ||
      (a.cuts.length && !includeSuggested)) return null;
  const top = Math.round(100*Math.max(a.combined,a.receivedScore));
  if (!top) return null;
  const delta = Math.round(100*a.impact);
  const band = rosterBands.find(([limit])=>Math.abs(delta)*100 <= limit*top);
  return band?.[delta>0 ? 1 : 2] ?? null;
}

export function marketComparison(a:number|null,b:number|null) {
  if (a == null || b == null || !Number.isFinite(a+b) || Math.min(a,b)<0) return null;
  const top = Math.round(Math.max(a,b)*100);
  if (!top) return null;
  const gap = Math.abs(Math.round(a*100)-Math.round(b*100))/top;
  return {gap, label:gap<=.05 ? 'Balanced' : gap<=.15 ? 'Slightly uneven' : 'Significantly uneven'};
}

export function placementAllowed(p:Player, key:Pool) {
  return key==='regular' || (key==='il' ? p.ilEligible : p.minorEligible) !== false;
}

export function hypotheticalPlan(): Plan {
  return {...initialPlan(), hypothetical:true};
}

export function toggleDrop(plan:Plan, group:NonNullable<ReturnType<typeof evaluateRoster>>['groups'][number], id:string):Plan {
  if (!group.required || !group.eligible.some(p=>p.assetId===id)) return plan;
  const current = group.selected.map(c=>c.p.assetId!);
  const selected = current.includes(id) ? current.filter(key=>key!==id)
    : [...current.slice(0,group.required-1),id];
  return {...plan,edits:{...plan.edits,[group.key]:selected}};
}

export function assessSide(trade: Exchange, plan: Plan) {
  const assessment = evaluateRoster(trade,plan);
  const required = assessment?.groups.reduce((n,g)=>n+g.required,0) ?? 0;
  const gained = (assessment?.regular.openAfter ?? 0)-(assessment?.regular.open ?? 0);
  return {trade,assessment,required,gained};
}

export type DropGroup = NonNullable<ReturnType<typeof evaluateRoster>>['groups'][number];

export function alternatives(group:DropGroup) {
  const used = new Set(group.selected.map(c=>c.p.assetId));
  return group.eligible.filter(p=>!used.has(p.assetId));
}

export function replaceDrop(plan:Plan, group:DropGroup, current:string, replacement:string):Plan {
  const ids = group.selected.map(c=>c.p.assetId!);
  const index = ids.indexOf(current);
  if (index<0 || !alternatives(group).some(p=>p.assetId===replacement)) return plan;
  ids[index]=replacement;
  return {...plan,edits:{...plan.edits,[group.key]:ids}};
}
