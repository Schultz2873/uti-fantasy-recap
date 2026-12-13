import { DatePipe, DOCUMENT } from '@angular/common';
import { mlbHeadshotRevision } from '../../../shared/player-headshot';
import type { FantasyScoringPeriod, MlbStatisticsFreshness } from '../../../shared/league-api/league-api-dtos';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { CategoryLeaderCard } from './category-leader-card';
import { CategoryLeadersData, type CategoryLeaders } from './category-leaders-data';

type View = 'season' | 'week';

interface Selection {
  season: number;
  mode: View;
  week?: number;
}

interface Leaderboard {
  season: number;
  mode: View;
  periods: FantasyScoringPeriod[];
  period: FantasyScoringPeriod | null;
  rosterDate: string | null;
  leaders: CategoryLeaders;
  freshness?: MlbStatisticsFreshness | null;
}

@Component({
  selector: '[uti-category-leaders]',
  standalone: true,
  imports: [CategoryLeaderCard, DatePipe],
  providers: [CategoryLeadersData],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './category-leaders-panel.html',
})
export class CategoryLeadersPanel {
  private readonly data = inject(CategoryLeadersData);
  protected readonly weeklyEnabled = this.data.fantasyPeriodsEnabled;
  protected readonly seasons = Array.from({ length: this.data.season - 2022 + (this.weeklyEnabled ? 1 : 0) },
    (_, index) => 2023 + index).reverse();
  protected readonly displayed = signal<Leaderboard>({
    season: this.data.season, mode: 'season', periods: [], period: null, rosterDate: null, leaders: [],
  });
  protected readonly index = computed(() => {
    const { periods, period } = this.displayed();
    return periods.findIndex(item => item.number === period?.number);
  });
  protected readonly loading = signal(true);
  protected readonly message = signal('');
  protected readonly hasCards = computed(() => {
    const { mode, leaders } = this.displayed();
    return mode === 'week' ? leaders.length > 0 : leaders.some(entry => entry.value !== 'N/A');
  });
  private readonly seasonCache = new Map<number, Awaited<ReturnType<CategoryLeadersData['loadSeason']>>>();
  private requested: Selection = { season: this.data.season, mode: 'season' };
  private request?: AbortController;
  protected readonly groups = computed(() => {
    const entries = this.displayed().leaders.map((leader, index) => ({ leader, index }));
    return [
      { title: 'Hitting', entries: entries.filter(({ leader }) => leader.group === 'hitting') },
      { title: 'Pitching', entries: entries.filter(({ leader }) => leader.group === 'pitching') },
    ];
  });
  protected readonly photoRevision = signal(mlbHeadshotRevision());

  constructor() {
    const destroy = inject(DestroyRef);
    const browser = inject(DOCUMENT).defaultView;
    destroy.onDestroy(() => this.request?.abort());
    afterNextRender(() => {
      void this.load(this.requested, true);
      if (!browser) return;
      const refreshPhotos = () => this.photoRevision.set(mlbHeadshotRevision());
      const timer = browser.setInterval(refreshPhotos, 60_000);
      browser.addEventListener('focus', refreshPhotos);
      destroy.onDestroy(() => {
        browser.clearInterval(timer);
        browser.removeEventListener('focus', refreshPhotos);
      });
    });
  }

  protected supportsFantasyWeeks(season: number) {
    return this.weeklyEnabled && season >= 2026;
  }

  protected canRefreshStats() {
    const { season, mode, period } = this.displayed();
    return mode === 'season' ? this.data.usesOnDemand(season) : !!period && this.data.usesLiveWeek(period);
  }

  protected refreshStats() {
    if (this.loading() || !this.canRefreshStats()) return;
    const { season, mode, period, periods } = this.displayed();
    void this.load({ season, mode, week: period?.number }, false, mode === 'week' ? periods : undefined);
  }

  protected changeSeason(select: HTMLSelectElement) {
    const season = Number(select.value);
    select.value = String(this.displayed().season);
    void this.load({ season, mode: this.supportsFantasyWeeks(season) ? this.requested.mode : 'season' });
  }

  protected changeMode(select: HTMLSelectElement) {
    const mode = select.value === 'week' ? 'week' : 'season';
    select.value = this.displayed().mode;
    this.selectMode(mode);
  }

  protected selectMode(view: View) {
    const season = this.requested.season;
    const mode = this.supportsFantasyWeeks(season) ? view : 'season';
    if (this.requested.mode === mode && !this.message()) return;
    void this.load({ season, mode });
  }

  protected changeWeek(select: HTMLSelectElement) {
    const week = Number(select.value);
    select.value = String(this.displayed().period?.number);
    this.selectWeek(week);
  }

  protected stepWeek(direction: number) {
    const { periods, season } = this.displayed();
    const index = this.requested.season === season && this.requested.week !== undefined
      ? periods.findIndex(item => item.number === this.requested.week) : this.index();
    const neighbor = periods[index + direction];
    if (neighbor) this.selectWeek(neighbor.number);
  }

  private selectWeek(week: number) {
    const { season, periods } = this.displayed();
    void this.load({ season, mode: 'week', week }, false, periods);
  }

  private async load(selection: Selection, initial = false, schedule?: FantasyScoringPeriod[]) {
    this.request?.abort();
    const { signal } = (this.request = new AbortController());
    this.requested = selection;
    this.loading.set(true);
    this.message.set('');

    try {
      const now = Date.now();
      const activeAt = (period: FantasyScoringPeriod) =>
        Date.parse(period.startsAt) <= now && now < Date.parse(period.endsAt);
      let { season, mode, week } = selection;
      if (initial && this.weeklyEnabled) {
        const year = new Date(now).getFullYear();
        const periods = await this.data.schedule(year, signal).catch(() => []);
        if (signal.aborted) return;
        const active = periods.find(activeAt);
        if (periods.length && now < Date.parse(periods[0].startsAt)) season = year - 1;
        if (active) {
          season = year;
          mode = 'week';
          week = active.number;
          schedule = periods;
        }
      }

      if (mode === 'season') {
        const cached = this.data.usesOnDemand(season) ? undefined : this.seasonCache.get(season);
        const data = cached ?? await this.data.loadSeason(signal, season);
        if (signal.aborted) return;
        const { leaders } = data;
        if (leaders.some(entry => entry.value !== 'N/A') && !this.data.usesOnDemand(season)) {
          this.seasonCache.set(season, data);
        }
        this.publish({ season, mode, ...data, periods: [], period: null, rosterDate: null },
          leaders.every(entry => entry.value === 'N/A') ? 'MLB category leaders are unavailable for this season.' : '');
        return;
      }

      const periods = schedule ?? await this.data.schedule(season, signal);
      if (signal.aborted) return;
      const period = periods.find(item => item.number === week) ?? periods.find(activeAt)
        ?? periods.filter(item => Date.parse(item.endsAt) <= now).pop() ?? periods[0] ?? null;
      if (!period) {
        this.publish({ season, mode, periods, period, leaders: [], rosterDate: null },
          'Fantasy week data is unavailable for this season.');
        return;
      }
      const { leaders, currentRoster, freshness, period: updated } = await this.data.loadPeriod(
        season, period.number, signal, this.data.usesLiveWeek(period, now));
      if (signal.aborted) return;
      this.publish({ season, mode, periods, period: updated ?? period, leaders, freshness,
        rosterDate: currentRoster?.observedOn ?? null },
        leaders.length ? '' : 'MLB statistics are unavailable for this fantasy week.');
    } catch {
      if (!signal.aborted) {
        const { season, mode } = this.displayed();
        this.requested = { season, mode };
        this.message.set('MLB category leaders could not load right now.');
      }
    } finally {
      if (!signal.aborted) this.loading.set(false);
    }
  }

  private publish(leaderboard: Leaderboard, message: string) {
    this.requested = { season: leaderboard.season, mode: leaderboard.mode };
    this.displayed.set(leaderboard);
    this.message.set(message);
  }
}
