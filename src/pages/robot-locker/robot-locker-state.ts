import { computed, inject, Injectable, signal } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

const labels = {
  hat: 'Headwear', jersey: 'Jerseys', accessory: 'Hands', eyes: 'Visors',
  shoulders: 'Shoulders', chest: 'Power cores', back: 'Back', feet: 'Cleats',
  companion: 'Companions',
} as const;
type Slot = keyof typeof labels;
type InventoryFilter = 'all' | 'equipped' | 'unlocked' | 'locked';
type Look = Record<Slot, string> & { robot: string; color: string };
interface Gear {
  id: string;
  name: string;
  rarity: string;
  requirement: string;
  metric: string;
  unlocked: boolean;
  known?: boolean;
  progress: number;
  target: number;
  evidence?: string;
}
type Reward = Gear & { slot: Slot };
interface LockerGlobals {
  UTI_ROSTERS?: { teams: Record<string, unknown> };
  UTI_WEEKLY_TEAM_STATS?: unknown[];
  UTI_SEASON_RESULTS?: unknown[];
  UTIRobotRewards?: { evaluate(team: string, weeks: unknown[], seasons: unknown[], year: number): Reward[] };
  UTIRobotLockerArt?: {
    colors: Record<string, string>;
    robotArt(look: Look, label: string): string;
    itemArt(id: string, color: string): string;
  };
}

const defaultLook: Look = {
  robot: 'Slugger', color: 'Teal', hat: 'cap', jersey: 'home', accessory: 'bat',
  eyes: 'none', shoulders: 'none', chest: 'none', back: 'none', feet: 'none', companion: 'none',
};
const starterNames: Partial<Record<Slot, Record<string, string>>> = {
  hat: { cap: 'Team cap', helmet: 'Batting helmet' },
  jersey: { home: 'Home jersey', away: 'Away jersey' },
  accessory: { bat: 'Clubhouse bat', glove: 'Fielding glove' },
};
const slots = Object.keys(labels) as Slot[];
const storageKey = 'uti-robot-locker-v1';

function starter(id: string, name: string, requirement = 'Starter gear', evidence = 'Starter gear'): Gear {
  return { id, name, requirement, evidence, rarity: 'Common', metric: 'starter', unlocked: true, progress: 1, target: 1 };
}

@Injectable()
export class RobotLockerState {
  private readonly globals = window as Window & LockerGlobals;
  private readonly art = this.requireArt();
  private readonly sanitizer = inject(DomSanitizer);
  private readonly saved = new Map<string, Partial<Look>>();
  readonly teams = Object.keys(this.globals.UTI_ROSTERS?.teams ?? {});
  readonly colors = Object.entries(this.art.colors);
  readonly slots = slots;
  readonly labels = labels;
  private readonly selectedTeam = signal(this.teams[0] ?? 'My team');
  private readonly selectedSlot = signal<Slot>('hat');
  private readonly selectedFilter = signal<InventoryFilter>('all');
  private readonly outfit = signal<Readonly<Look>>({ ...defaultLook });
  private readonly saveStatus = signal('Outfits save on this browser. Achievement progress uses the 2026 league archive.');
  readonly team = this.selectedTeam.asReadonly();
  readonly slot = this.selectedSlot.asReadonly();
  readonly look = this.outfit.asReadonly();
  readonly status = this.saveStatus.asReadonly();
  private readonly inventory = computed(() => {
    const rewards = this.globals.UTIRobotRewards?.evaluate(this.team(),
      this.globals.UTI_WEEKLY_TEAM_STATS ?? [], this.globals.UTI_SEASON_RESULTS ?? [], 2026) ?? [];
    return Object.fromEntries(slots.map(slot => {
      const items: Gear[] = rewards.filter(item => item.slot === slot);
      if (!starterNames[slot]) items.unshift(starter('none', 'Unequipped', 'Leave this slot empty.', 'Optional slot'));
      else if (!rewards.length) {
        items.push(...Object.entries(starterNames[slot]).map(([id, name]) => starter(id, name)));
      }
      return [slot, items];
    })) as Record<Slot, Gear[]>;
  });
  readonly equipment = computed(() => slots.map(slot => ({
    slot, name: this.inventory()[slot].find(item => item.id === this.look()[slot])?.name ?? 'Unequipped',
  })));
  readonly description = computed(() => this.equipment()
    .filter(({ slot }) => this.look()[slot] !== 'none').map(({ name }) => name).join(' · '));
  readonly visible = computed(() => this.inventory()[this.slot()].filter(item => {
    switch (this.selectedFilter()) {
      case 'equipped': return this.equipped(item);
      case 'unlocked': return item.unlocked;
      case 'locked': return !item.unlocked;
      default: return true;
    }
  }).map(item => ({
    ...item,
    image: this.sanitizer.bypassSecurityTrustHtml(this.art.itemArt(item.id, this.look().color)),
  })));
  readonly achievements = computed(() => slots.flatMap(slot => this.inventory()[slot]
    .filter(item => item.metric !== 'starter').map(item => ({ ...item, slot }))));
  readonly earnedCount = computed(() => this.achievements().filter(item => item.unlocked).length);
  readonly preview = computed(() => this.robotImage(this.look(), 'Slugger wearing your selected gear'));
  readonly matchup = computed(() => this.robotImage(this.look(), 'Your equipped matchup robot'));
  readonly opponent = this.robotImage({ ...defaultLook, color: 'Orange', hat: 'helmet', jersey: 'away', accessory: 'glove' }, 'Example opponent robot');

  constructor() {
    if (!this.teams.length) this.teams.push('My team');
    try {
      const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        for (const [team, look] of Object.entries(value)) {
          if (look && typeof look === 'object') this.saved.set(team, look);
        }
      }
    } catch {
      this.saveStatus.set('Browser storage is unavailable. You can still try on gear.');
    }
    this.restoreLook();
  }

  selectTeam(team: string) {
    if (!this.teams.includes(team)) return;
    this.selectedTeam.set(team);
    this.saveStatus.set('');
    this.restoreLook();
  }

  selectColor(color: string) {
    if (!Object.hasOwn(this.art.colors, color)) return;
    this.outfit.update(look => ({ ...look, color }));
    this.persist('Color updated.');
  }

  equip(item: Gear) {
    if (!item.unlocked) return;
    this.outfit.update(look => ({ ...look, [this.slot()]: item.id }));
    this.persist(`${item.name} equipped.`);
  }

  equipped(item: Gear) {
    return this.look()[this.slot()] === item.id;
  }

  selectSlot(slot: Slot) {
    this.selectedSlot.set(slot);
  }

  setFilter(filter: string) {
    if (filter === 'all' || filter === 'equipped' || filter === 'unlocked' || filter === 'locked') {
      this.selectedFilter.set(filter);
    }
  }

  itemState(item: Gear) {
    if (!item.unlocked) return 'LOCKED';
    if (this.equipped(item)) return 'EQUIPPED';
    return item.metric === 'starter' ? 'STARTER GEAR' : 'EARNED';
  }

  progress(item: Gear) {
    return Math.min(item.progress, item.target);
  }

  reset() {
    this.outfit.set({ ...defaultLook });
    this.persist('Look reset.');
  }

  private restoreLook() {
    const saved = this.saved.get(this.team());
    const next = { ...defaultLook };
    if (saved?.color && Object.hasOwn(this.art.colors, saved.color)) next.color = saved.color;
    for (const slot of slots) {
      const id = saved?.[slot];
      if (id && this.inventory()[slot].some(item => item.id === id && item.unlocked)) next[slot] = id;
    }
    this.outfit.set(next);
  }

  private persist(message: string) {
    this.saved.set(this.team(), this.look());
    try {
      localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(this.saved)));
      this.saveStatus.set(`${message} Saved on this browser.`);
    } catch {
      this.saveStatus.set(`${message} Browser storage is unavailable; this look will reset after refresh.`);
    }
  }

  private robotImage(look: Look, label: string) {
    // The bundled renderer emits SVG from catalog IDs and validated outfit values.
    return this.sanitizer.bypassSecurityTrustHtml(this.art.robotArt(look, label));
  }

  private requireArt() {
    const art = this.globals.UTIRobotLockerArt;
    if (!art) throw Error('Robot artwork could not load');
    return art;
  }
}
