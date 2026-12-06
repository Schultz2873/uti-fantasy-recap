import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import {
  type DraftPhase, type DraftPick, type DraftSession, type Rosters, type SetupField,
  isPhase, isPick, newDraftSession, normalizeName, phases, teamTotals, timeLeft, validSession,
} from './draft-session';

interface RankedPlayer {
  rank: number;
  name: string;
  position: string;
  team: string;
}
interface Rankings {
  source: string;
  updated: string;
  players: RankedPlayer[];
}
interface DraftGlobals {
  UTI_DRAFT_ORDER?: { season: number; picks: string[] };
  UTI_ROSTERS?: { updated?: string; teams: Rosters };
}

const teamCodes = ['BTA', 'YDKB', 'MAC', 'MSH', 'BB', 'DC', 'JST', 'MIZ', 'GUN', 'GGM'];

@Injectable()
export class DraftNightState {
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private readonly browser = this.document.defaultView as (Window & DraftGlobals) | null;
  private readonly draftOrder = this.browser?.UTI_DRAFT_ORDER;
  private readonly roster = this.browser?.UTI_ROSTERS;
  private readonly rosters = this.roster?.teams ?? {};
  private readonly rostered = new Set(Object.values(this.rosters).flat().map(player => normalizeName(player[2])));

  readonly season = this.draftOrder?.season;
  readonly teams = this.draftOrder?.picks ?? [];
  readonly display = new URL(this.document.URL).searchParams.has('display');
  private readonly key = `uti-draft-night-${this.season}-v1`;
  private readonly state = signal(newDraftSession(this.teams, this.rosters));
  private readonly history = signal<DraftSession[]>([]);
  private readonly rankings = signal<Rankings | undefined>(undefined);
  private readonly rankingsError = signal(false);
  private readonly now = signal(Date.now());
  private readonly announcement = signal<DraftPick | null>(null);
  readonly message = signal('');
  readonly boardFilter = signal<DraftPhase | 'all'>('minor');
  readonly search = signal('');
  readonly session = this.state.asReadonly();
  readonly reveal = this.announcement.asReadonly();

  readonly ready = !!this.teams.length;
  readonly canUndo = computed(() => this.history().length > 0);
  readonly phase = computed(() => this.state().phase);
  readonly turn = computed(() => this.state().turn[this.phase()]);
  readonly current = computed(() => this.teams[this.turn() % this.teams.length] ?? '');
  readonly onDeck = computed(() => this.teams[(this.turn() + 1) % this.teams.length] ?? '');
  readonly round = computed(() => this.teams.length ? Math.floor(this.turn() / this.teams.length) + 1 : 1);
  readonly clock = computed(() => {
    const seconds = timeLeft(this.state().timer, this.now());
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  });
  readonly picks = computed(() => this.state().events.filter(isPick));
  readonly recent = computed(() => this.picks().map((pick, index) => ({ ...pick, number: index + 1 })).slice(-6).reverse());
  readonly feed = computed(() => [...this.state().events].reverse());
  private readonly byName = computed(() => new Map(this.rankings()?.players.map(player => [normalizeName(player.name), player])));
  private readonly drafted = computed(() => new Set(this.picks().map(pick => normalizeName(pick.player))));
  readonly available = computed(() => (this.rankings()?.players ?? []).filter(player => {
    const name = normalizeName(player.name);
    return !this.rostered.has(name) && !this.drafted().has(name);
  }));
  readonly matching = computed(() => {
    const query = this.search().toLowerCase();
    return this.available().filter(player => `${player.name} ${player.position} ${player.team}`.toLowerCase().includes(query))
      .sort((a, b) => a.rank - b.rank).slice(0, 100);
  });
  readonly rankingSource = computed(() => {
    const ranks = this.rankings();
    if (this.rankingsError()) return 'Dynasty rankings could not load. You can still enter players manually.';
    return ranks ? `${ranks.source} dynasty ranks · ${ranks.updated}. Roster cache: ${this.roster?.updated ?? 'unavailable'}. Showing up to 100 matches.`
      : 'Loading dynasty rankings…';
  });
  readonly teamHeaders = computed(() => this.teams.map((team, index) => ({
    team,
    code: teamCodes[index] ?? team,
    ...teamTotals(this.state(), team),
  })));
  readonly board = computed(() => {
    if (!this.teams.length) return [];
    const state = this.state();
    const filter = this.boardFilter();
    const stages = filter === 'all' ? phases : [filter];
    const counters = { minor: 0, auction: 0 };
    const events = state.events.map(event => ({ event, round: Math.floor(counters[event.phase]++ / this.teams.length) + 1 }));
    return stages.flatMap(phase => {
      const currentRound = Math.floor(state.turn[phase] / this.teams.length) + 1;
      const phaseEvents = events.filter(entry => entry.event.phase === phase);
      const count = Math.max(phase === 'minor' ? 7 : 1, currentRound, ...phaseEvents.map(entry => entry.round));
      return Array.from({ length: count }, (_, index) => ({
        phase,
        round: index + 1,
        cells: this.teams.map(team => ({
          team,
          onClock: state.phase === phase && this.current() === team && currentRound === index + 1,
          entries: phaseEvents.filter(entry => entry.round === index + 1 && entry.event.team === team).map(({ event }) => event),
        })),
      }));
    });
  });

  constructor() {
    try {
      const raw = this.browser?.localStorage.getItem(this.key);
      if (raw) this.state.set(this.parseSession(raw));
    } catch {
      this.message.set('Saved session could not be read. Export backups regularly.');
    }
    if (!this.ready) this.message.set('Draft order data could not load.');
    this.boardFilter.set(this.phase());
    const timer = setInterval(() => this.now.set(Date.now()), 250);
    this.browser?.addEventListener('storage', this.syncFromStorage);
    this.destroy.onDestroy(() => {
      clearInterval(timer);
      this.browser?.removeEventListener('storage', this.syncFromStorage);
    });
    void this.loadRankings();
  }

  selectPhase(value: string) {
    if (!isPhase(value) || !this.change(next => {
      next.phase = value;
      this.resetTimerFor(next);
    })) return;
    this.boardFilter.set(value);
  }

  setBoardFilter(value: string) {
    if (value === 'all' || isPhase(value)) this.boardFilter.set(value);
  }

  position(player: string) {
    return this.byName().get(normalizeName(player))?.position || 'Prospect';
  }

  record(raw: string, winner: string, amount: string, eligible: boolean) {
    if (!this.ready || this.display) return false;
    const name = raw.trim();
    const key = normalizeName(name);
    const player = this.byName().get(key)?.name || name;
    const phase = this.phase();
    const team = phase === 'minor' ? this.current() : winner;
    if (!this.teams.includes(team)) return false;
    const price = phase === 'auction' ? Number(amount) : 0;
    const totals = teamTotals(this.state(), team);
    let error = '';
    if (!player) error = 'Enter a player.';
    else if (this.rostered.has(key)) error = 'This player is owned in the roster cache. Refresh roster data after cuts before selecting them.';
    else if (this.drafted().has(key)) error = 'That player has already been selected.';
    else if (phase === 'minor' && (!eligible || totals.minor >= 7)) error = 'Verify Fantrax minor eligibility and an open minor roster spot.';
    else if (phase === 'auction' && (!Number.isInteger(price) || price < 1 || price > totals.budget || totals.active >= 30)) {
      error = 'Check the winning bid, remaining funds, and active roster space.';
    }
    if (error) {
      this.message.set(error);
      return false;
    }
    const pick: DraftPick = { id: Date.now(), type: 'pick', phase, team, player, price };
    this.change(next => {
      next.events.push(pick);
      next.turn[phase]++;
      this.resetTimerFor(next);
    }, 'Selection recorded. Enter it in Fantrax separately.');
    this.announcement.set(pick);
    return true;
  }

  pass() {
    this.change(next => {
      next.events.push({ id: Date.now(), type: 'pass', phase: next.phase, team: this.current() });
      next.turn[next.phase]++;
      this.resetTimerFor(next);
    });
  }

  undo() {
    if (this.display) return;
    const history = this.history();
    const previous = history.at(-1);
    if (!previous) return;
    this.history.set(history.slice(0, -1));
    this.state.set(previous);
    this.save('Last action undone.');
  }

  setSetup(team: string, field: SetupField, input: string) {
    const value = Number(input);
    const session = this.state();
    const totals = teamTotals(session, team);
    const original = session.setup[team][field];
    const change = value - original;
    const invalid = !Number.isInteger(value) || value < 0
      || (field === 'minor' && totals.minor + change > 7)
      || (field === 'active' && totals.active + change > 30)
      || (field === 'purchases' && totals.budget + change * 50 < 0);
    if (invalid) {
      this.message.set('That count exceeds capacity or would make the auction budget negative.');
      return original;
    }
    return this.change(next => { next.setup[team][field] = value; }) ? value : original;
  }

  toggleClock() {
    this.change(({ timer }) => {
      const now = Date.now();
      if (timer.ends) {
        timer.remaining = timeLeft(timer, now);
        timer.ends = null;
      } else {
        timer.ends = now + timer.remaining * 1000;
      }
      this.now.set(now);
    });
  }

  resetClock() {
    this.change(next => this.resetTimerFor(next));
  }

  setSeconds(input: string) {
    const seconds = Number(input);
    if (!Number.isInteger(seconds) || seconds < 10 || seconds > 3600) return this.state().timer.seconds;
    return this.change(next => { next.timer.seconds = seconds; this.resetTimerFor(next); })
      ? seconds : this.state().timer.seconds;
  }

  parseSession(raw: string): DraftSession {
    const next: unknown = JSON.parse(raw);
    if (!validSession(next, this.teams)) throw Error('Invalid draft session');
    return next;
  }

  restore(session: DraftSession) {
    if (!this.ready || this.display) return;
    this.history.update(history => [...history, this.state()]);
    this.state.set(session);
    this.save('Backup restored.');
  }

  private async loadRankings() {
    try {
      const url = new URL('data/fantraxhq-rankings.js', this.document.URL);
      const module: { fantraxHQRankings: Rankings } = await import(url.href);
      this.rankings.set(module.fantraxHQRankings);
    } catch (error) {
      console.error(error);
      this.rankingsError.set(true);
    }
  }

  private resetTimerFor(next: DraftSession) {
    next.timer.remaining = next.timer.seconds;
    next.timer.ends = null;
  }

  private change(update: (next: DraftSession) => void, message?: string) {
    if (!this.ready || this.display) return false;
    const current = this.state();
    const next = structuredClone(current);
    update(next);
    this.history.update(history => [...history, current]);
    this.state.set(next);
    this.save(message);
    return true;
  }

  private save(message?: string) {
    try {
      this.browser?.localStorage.setItem(this.key, JSON.stringify(this.state()));
      if (message) this.message.set(message);
    } catch {
      this.message.set('Could not save in this browser. Export a backup before leaving.');
    }
  }

  private readonly syncFromStorage = (event: StorageEvent) => {
    if (event.key !== this.key || !event.newValue) return;
    try {
      const next = this.parseSession(event.newValue);
      const last = next.events.at(-1);
      const fresh = last?.type === 'pick' && !this.state().events.some(entry => entry.id === last.id);
      this.state.set(next);
      this.history.set([]);
      if (fresh) this.announcement.set(last);
    } catch {
      this.message.set('Could not read the updated session.');
    }
  };
}
