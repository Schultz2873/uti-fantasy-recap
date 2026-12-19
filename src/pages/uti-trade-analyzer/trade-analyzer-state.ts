import type { DraftOrder } from './trade-analyzer-model';
import { computed, inject, Injectable, signal } from '@angular/core';
import { TradeAnalyzerData, type Player } from './trade-analyzer-data';
import {
  buildDraftPicks, canSelect, getPlayerKey, isDraftPick, matchesAsset, normalizeName, rosterAssets,
} from './trade-analyzer-model';

export type Side = 'sideA' | 'sideB';
export const SIDES: readonly Side[] = ['sideA', 'sideB'];

@Injectable()
export class TradeAnalyzerState {
  private readonly data = inject(TradeAnalyzerData);
  private readonly snapshot = signal<Awaited<ReturnType<TradeAnalyzerData['load']>> | null>(null);
  readonly teamOptions = computed(() => this.snapshot()?.teams ?? []);
  private readonly order = (window as Window & {UTI_DRAFT_ORDER?:DraftOrder}).UTI_DRAFT_ORDER ?? {season:0,picks:[]};
  private readonly picks = computed(() => buildDraftPicks(this.teamOptions(),this.order));
  private readonly selected = signal<Record<Side, string[]>>({ sideA: [], sideB: [] });
  private readonly teams = signal<Record<Side, string>>({ sideA: 'Gunnarrhea', sideB: 'Dixon Cider' });
  private readonly queries = signal<Record<Side, string>>({ sideA: '', sideB: '' });
  private readonly activeSearch = signal<Side | null>(null);
  private readonly players = computed(()=>this.snapshot()?.players ?? []);
  private readonly assets = computed(()=>[...this.players(), ...this.picks()]
    .sort((a,b)=>(b.dynastyValue ?? 0)-(a.dynastyValue ?? 0)));
  private readonly assetsByKey = computed(() => new Map(this.assets().map(asset => [getPlayerKey(asset), asset])));
  private readonly packages = computed(() => ({
    sideA: this.resolve(this.selected().sideA),
    sideB: this.resolve(this.selected().sideB),
  }));

  readonly searchSide = this.activeSearch.asReadonly();
  readonly error = signal('');
  readonly ready = computed(() => this.teamOptions().length > 0);
  readonly source = computed(() => this.snapshot()?.source);
  readonly warning = computed(() => this.snapshot()?.warning);
  async load() {
    this.error.set('');
    try {
      const snapshot = await this.data.load();
      const a = snapshot.teams.find(t => t.name === 'Gunnarrhea') ?? snapshot.teams[0];
      const b = snapshot.teams.find(t => t.name === 'Dixon Cider' && t.id !== a?.id)
        ?? snapshot.teams.find(t => t.id !== a?.id);
      this.clear();
      this.teams.set({ sideA: a?.id ?? '', sideB: b?.id ?? '' });
      this.snapshot.set(snapshot);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    }
  }

  teamId(side: Side) {
    return this.teams()[side];
  }

  team(side: Side) {
    return this.teamOptions().find(team => team.id === this.teamId(side))?.name ?? '';
  }

  owns(side: Side, player: Player) {
    return (player.teamId ?? player.fantasyTeam) === this.teamId(side);
  }

  fullRoster(side: Side) {
    return this.players().filter(p => this.owns(side,p) && !isDraftPick(p));
  }

  package(side: Side) {
    return this.packages()[side];
  }

  search(side: Side, query: string) {
    const selected = new Set(this.selected()[side]);
    const filter = normalizeName(query);
    return rosterAssets(this.assets(), this.teamId(side))
      .filter(player => !selected.has(getPlayerKey(player)) && matchesAsset(player, filter));
  }

  query(side: Side) {
    return this.queries()[side];
  }

  openSearch(side: Side, query: string) {
    if (!this.ready()) return;
    this.queries.update(queries => ({ ...queries, [side]: query }));
    this.activeSearch.set(side);
  }

  closeSearch() {
    this.activeSearch.set(null);
  }

  setTeam(side: Side, team: string) {
    if (!this.teamOptions().some(t => t.id === team) || team === this.teamId(side === 'sideA' ? 'sideB' : 'sideA')) return;
    this.closeSearch();
    this.queries.update(queries => ({ ...queries, [side]: '' }));
    this.teams.update(teams => ({ ...teams, [side]: team }));
    this.selected.update(selected => ({
      ...selected, [side]: rosterAssets(this.resolve(selected[side]), team).map(getPlayerKey),
    }));
  }

  add(side: Side, player: Player) {
    const key = getPlayerKey(player);
    const { sideA, sideB } = this.selected();
    if (!canSelect(player, this.teamId(side), this.assetsByKey(), [...sideA, ...sideB])) return;
    this.selected.update(selected => ({ ...selected, [side]: [...selected[side], key] }));
    this.closeSearch();
    this.queries.set({ sideA: '', sideB: '' });
  }

  remove(side: Side, player: Player) {
    this.selected.update(selected => ({
      ...selected, [side]: selected[side].filter(key => key !== getPlayerKey(player)),
    }));
  }

  clear() {
    this.selected.set({ sideA: [], sideB: [] });
  }

  private resolve(keys: string[]) {
    const assets = this.assetsByKey();
    return keys.flatMap(key => {
      const player = assets.get(key);
      return player ? [player] : [];
    });
  }
}
