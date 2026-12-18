import { LEAGUE_API_CONFIG } from '../../shared/league-api/league-api';
import type { DraftOrder } from './trade-analyzer-model';
import { computed, inject, Injectable, signal } from '@angular/core';
import { TradeAnalyzerData, type Player, type ScoreMode } from './trade-analyzer-data';
import {
  buildDraftPicks, canSelect, formatCategory, getCategoryImpactDiffs, getFairness, getFitScoreForPlayers,
  getGrade, getPlayerKey, getRiskSummaryForPlayers, isDraftPick, matchesAsset, normalizeName, rosterAssets,
} from './trade-analyzer-model';

export type Side = 'sideA' | 'sideB';
export const SIDES: readonly Side[] = ['sideA', 'sideB'];

@Injectable()
export class TradeAnalyzerState {
  private readonly data = inject(TradeAnalyzerData);
  private readonly snapshot = signal<Awaited<ReturnType<TradeAnalyzerData['load']>> | null>(null);
  readonly teamOptions = computed(() => this.snapshot()?.teams ?? []);
  private readonly order = inject(LEAGUE_API_CONFIG).rosterImpactPreview
    ? (window as Window & {UTI_DRAFT_ORDER?:DraftOrder}).UTI_DRAFT_ORDER ?? {season:0,picks:[]}
    : undefined;
  private readonly picks = computed(() => buildDraftPicks(this.teamOptions(),this.order));
  private readonly selected = signal<Record<Side, string[]>>({ sideA: [], sideB: [] });
  private readonly teams = signal<Record<Side, string>>({ sideA: 'Gunnarrhea', sideB: 'Dixon Cider' });
  private readonly mode = signal<ScoreMode>('dynasty');
  private readonly adjusted = signal(true);
  private readonly queries = signal<Record<Side, string>>({ sideA: '', sideB: '' });
  private readonly activeSearch = signal<Side | null>(null);
  private readonly players = computed(() => {
    const snapshot = this.snapshot();
    if (!snapshot) return [];
    return this.mode() === 'dynasty' ? snapshot.players :
      snapshot.players.map(player => snapshot.withScoreMode(player, this.mode()));
  });
  private readonly assets = computed(() => {
    if (!this.snapshot()) return [];
    const assets = [...this.players(), ...this.picks()];
    return this.mode() === 'dynasty'
      ? assets.sort((a, b) => (b.dynastyValue ?? 0) - (a.dynastyValue ?? 0))
      : assets;
  });
  private readonly assetsByKey = computed(() => new Map(this.assets().map(asset => [getPlayerKey(asset), asset])));
  private readonly packages = computed(() => ({
    sideA: this.resolve(this.selected().sideA),
    sideB: this.resolve(this.selected().sideB),
  }));

  readonly scoreMode = this.mode.asReadonly();
  readonly rosterAdjustment = this.adjusted.asReadonly();
  readonly searchSide = this.activeSearch.asReadonly();
  readonly error = signal('');
  readonly ready = computed(() => this.teamOptions().length > 0);
  readonly source = computed(() => this.snapshot()?.source);
  readonly warning = computed(() => this.snapshot()?.warning);
  readonly ratingsSummary = computed(() => this.snapshot()?.ratingsSummary ?? 'Loading player rating sources…');
  readonly tableFilter = signal('');
  readonly table = computed(() => {
    const filter = normalizeName(this.tableFilter());
    return this.assets().filter(player => SIDES.some(side => this.owns(side, player))
      && matchesAsset(player, filter, true)).slice(0, 260);
  });

  readonly result = computed(() => {
    const { sideA, sideB } = this.packages();
    const snapshot = this.snapshot();
    const model = snapshot?.packageModel;
    const comparison = model?.comparePackages(sideA, sideB, model.replacementScore(this.players()), this.adjusted());
    const a = comparison?.a ?? 0;
    const b = comparison?.b ?? 0;
    const teamA = this.team('sideA');
    const teamB = this.team('sideB');
    const assets = [...sideA, ...sideB];
    const unrated = (player: Player) => player.dynastyValue == null || (this.mode() === 'performance' && isDraftPick(player));
    const title = (players: Player[]) => snapshot?.packageTiers(players, this.mode()) ?? 'No assets';
    const receiving = (players: Player[]) => players.some(unrated) ? 'Unrated' : title(players);
    const fairness = getFairness(a, b);
    let assessment = fairness.label;
    let label = fairness.label;
    let css = fairness.className;
    let winner = a === b ? 'Even' : b > a ? teamA : teamB;
    let note = 'Estimated trade value. Team needs and upside still matter.';

    if (assets.some(unrated)) {
      assessment = '?';
      label = 'Incomplete comparison';
      css = '';
      winner = 'Incomplete';
      note = 'A selected asset lacks a model valuation for this view. Draft picks are supported only in dynasty mode.';
    }
    if (!sideA.length || !sideB.length) {
      assessment = 'Pending';
      label = 'Awaiting a package';
      css = 'pending';
      winner = 'Build both sides';
      note = 'Add at least one player or pick to each team to compare the deal.';
    } else if (assets.some(player => !isDraftPick(player) && !player.dynastyRank && player.dynastyValue != null)) {
      note += ' Includes local estimates for players outside the FantraxHQ list.';
    }

    return {
      assessment, label, css, winner, note,
      receivedA: receiving(sideB), receivedB: receiving(sideA),
      gradeA: getGrade(getFitScoreForPlayers(sideB, teamA)),
      gradeB: getGrade(getFitScoreForPlayers(sideA, teamB)),
      adjustmentNote: comparison?.active
        ? 'The model accounts for extra player slots using rated free-agent replacement value. Actual cuts may differ.'
        : 'The model uses unadjusted package values. Slot adjustment is disabled or unavailable.',
    };
  });

  readonly impacts = computed(() => {
    const { sideA, sideB } = this.packages();
    return getCategoryImpactDiffs(sideA, sideB).slice(0, 6).map(item => ({
      category: formatCategory(item.category),
      team: this.team(item.diff > 0 ? 'sideA' : 'sideB'),
      positive: item.diff > 0,
      amount: Math.abs(item.diff),
    }));
  });
  readonly categoryNote = computed(() => {
    if (!this.hasAssets()) return 'Add players to see which side gains the better category profile.';
    const best = this.impacts()[0];
    return best ? `${best.team} receives the biggest category edge in ${best.category}.`
      : 'Category profile is basically even. Congrats, somehow this is not chaos.';
  });
  readonly riskNote = computed(() => {
    const snapshot = this.snapshot();
    if (!snapshot || !this.hasAssets()) return 'Risk and dynasty-window notes will appear here.';
    const { sideA, sideB } = this.packages();
    if ([...sideA, ...sideB].some(p => p.assetId && (p.age == null || p.riskPenalty == null))) {
      return 'Risk and age comparison unavailable for this package. A player has no verified profile.';
    }
    const a = getRiskSummaryForPlayers(sideB, snapshot.isTop100Prospect);
    const b = getRiskSummaryForPlayers(sideA, snapshot.isTop100Prospect);
    const teamA = this.team('sideA');
    const teamB = this.team('sideB');
    const riskier = a.risk === b.risk ? 'Neither side' : a.risk > b.risk ? teamA : teamB;
    const younger = a.age === b.age ? 'neither side' : a.age < b.age ? teamA : teamB;
    const prospects = a.prospects || b.prospects ? ` Prospect count received: ${teamA} ${a.prospects}, ${teamB} ${b.prospects}.` : '';
    const picks = a.picks || b.picks ? ` Draft picks received: ${teamA} ${a.picks}, ${teamB} ${b.picks}.` : '';
    return `${riskier} receives more risk. ${younger} receives the younger dynasty window.${prospects}${picks}`;
  });

  async load() {
    this.error.set('');
    try {
      const snapshot = await this.data.load('dynasty');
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

  tier(player: Player) {
    return this.snapshot()?.baseballTier(player, this.mode());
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

  setScoreMode(mode: ScoreMode) {
    this.closeSearch();
    this.mode.set(mode);
  }

  setRosterAdjustment(enabled: boolean) {
    this.adjusted.set(enabled);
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

  private hasAssets() {
    const { sideA, sideB } = this.packages();
    return sideA.length > 0 || sideB.length > 0;
  }

  private resolve(keys: string[]) {
    const assets = this.assetsByKey();
    return keys.flatMap(key => {
      const player = assets.get(key);
      return player ? [player] : [];
    });
  }
}
