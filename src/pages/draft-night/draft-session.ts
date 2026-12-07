export const phases = ['minor', 'auction'] as const;
export type DraftPhase = typeof phases[number];
export type SetupField = 'active' | 'minor' | 'purchases';
export interface DraftEvent {
  id?: number;
  team: string;
  phase: DraftPhase;
  type: 'pick' | 'pass';
}
export interface DraftPick extends DraftEvent {
  type: 'pick';
  player: string;
  price: number;
}
export type Selection = DraftPick | (DraftEvent & { type: 'pass' });
export type RosterPlayer = readonly [slot: string, status: string, name: string, ...details: unknown[]];
export type Rosters = Readonly<Record<string, readonly RosterPlayer[]>>;

export interface DraftSession {
  phase: DraftPhase;
  turn: Record<DraftPhase, number>;
  events: Selection[];
  setup: Record<string, Record<SetupField, number>>;
  timer: { seconds: number; remaining: number; ends: number | null };
}

export const normalizeName = (name: string) => name.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function isPhase(value: unknown): value is DraftPhase {
  return value === 'minor' || value === 'auction';
}

export function newDraftSession(teams: readonly string[], rosters: Rosters): DraftSession {
  const byName = new Map(Object.entries(rosters).map(([name, roster]) => [normalizeName(name), roster]));
  return {
    phase: 'minor',
    turn: { minor: 0, auction: 0 },
    events: [],
    setup: Object.fromEntries(teams.map(team => {
      const roster = byName.get(normalizeName(team)) ?? [];
      return [team, {
        minor: roster.filter(player => player[1] === 'MINORS').length,
        active: roster.filter(player => !['MINORS', 'INJURED_RESERVE'].includes(player[1])).length,
        purchases: 0,
      }];
    })),
    timer: { seconds: 120, remaining: 120, ends: null },
  };
}

const nonnegativeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

export function validSession(value: unknown, teams: readonly string[]): value is DraftSession {
  if (!value || typeof value !== 'object') return false;
  const { phase, turn, events, setup, timer } = value as Partial<DraftSession>;
  if (!isPhase(phase) || !timer) return false;
  return phases.every(stage => nonnegativeInteger(turn?.[stage]))
    && teams.every(team => (['minor', 'active', 'purchases'] as const)
      .every(field => nonnegativeInteger(setup?.[team]?.[field])))
    && Array.isArray(events) && events.every(event => event && teams.includes(event.team) && isPhase(event.phase)
      && (event.type === 'pass' || (event.type === 'pick' && typeof event.player === 'string'
        && !!event.player.trim() && nonnegativeInteger(event.price))))
    && Number.isFinite(timer.seconds) && timer.seconds >= 10 && timer.seconds <= 3600
    && Number.isFinite(timer.remaining) && timer.remaining >= 0
    && (timer.ends === null || Number.isFinite(timer.ends));
}

export function isPick(event: Selection): event is DraftPick {
  return event.type === 'pick';
}

export function teamTotals(session: DraftSession, team: string) {
  const { minor, active, purchases } = session.setup[team];
  const picks = session.events.filter(isPick).filter(pick => pick.team === team);
  return {
    minor: minor + picks.filter(pick => pick.phase === 'minor').length,
    active: active + picks.filter(pick => pick.phase === 'auction').length,
    budget: 150 + purchases * 50 - picks.reduce((sum, pick) => sum + pick.price, 0),
  };
}

export function timeLeft(timer: DraftSession['timer'], now: number) {
  return timer.ends ? Math.max(0, Math.ceil((timer.ends - now) / 1000)) : timer.remaining;
}
