import type { Player } from './trade-analyzer-data';

export const bands = [
  [5, 'A−', 'A−'], [10, 'A−', 'B+'], [15, 'A', 'B'], [20, 'A', 'B−'],
  [25, 'A', 'C+'], [30, 'A', 'C'], [35, 'A+', 'C−'], [40, 'A+', 'D+'],
  [45, 'A+', 'D'], [50, 'A+', 'D−'], [100, 'A+', 'F'],
] as const;

const cents = (value: number) => Math.round(value * 100);

export function marketOffer(players: Player[], dynasty: boolean) {
  let total = 0;
  let slots = 0;
  let missing = false;
  for (const p of players) {
    const pick = p.assetType === 'draftPick';
    if (!pick) slots++;
    const value = p.dynastyValue;
    if ((pick && !dynasty) || value == null || !Number.isFinite(value) || value < 0) missing = true;
    else total += cents(value);
  }
  return { total: total / 100, slots, missing };
}

// Each side receives the other package. Compare cents before display rounding.
export function valueGrades(a: number, b: number, complete: boolean) {
  if (!complete || ![a,b].every(v => Number.isFinite(v) && v >= 0)) return null;
  const delta = cents(b) - cents(a);
  const top = Math.max(cents(a), cents(b));
  if (!top) return null;
  const gap = Math.abs(delta) / top;
  const [, high, low] = bands.find(([limit]) => Math.abs(delta) * 100 <= limit * top)!;
  return { sideA: delta > 0 ? high : low, sideB: delta > 0 ? low : high, net: delta / 100, gap };
}

// Eligible players come only from the recipient's retained roster.
export function ownerImpact(net: number, required: number, keys: string[], eligible: Map<string, Player>) {
  if (!Number.isInteger(required) || required <= 0 || keys.length !== required ||
      new Set(keys).size !== required || !Number.isFinite(net)) return null;
  let cost = 0;
  for (const key of keys) {
    const p = eligible.get(key);
    const value = p?.dynastyValue;
    if (!p || p.assetType === 'draftPick' || value == null || !Number.isFinite(value) || value < 0) return null;
    cost += cents(value);
  }
  return { cost: cost / 100, net: (cents(net) - cost) / 100 };
}