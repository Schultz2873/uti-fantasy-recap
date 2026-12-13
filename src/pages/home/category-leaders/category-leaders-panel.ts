import { DatePipe } from '@angular/common';
import type { FantasyScoringPeriod } from '../../../shared/league-api/league-api-dtos';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { CategoryLeaderCard } from './category-leader-card';
import { CategoryLeadersData, type CategoryLeaders } from './category-leaders-data';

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
  protected readonly season = signal(this.data.season);
  protected readonly seasons = Array.from({ length: this.data.season - 2022 + (this.weeklyEnabled ? 1 : 0) },
    (_, index) => 2023 + index).reverse();
  protected readonly mode = signal<'season' | 'week'>('season');
  protected readonly periods = signal<FantasyScoringPeriod[]>([]);
  protected readonly period = signal<FantasyScoringPeriod | null>(null);
  protected readonly rosterDate = signal<string | null>(null);
  protected readonly index = computed(() => this.periods().findIndex(item => item.number === this.period()?.number));
  private request?: AbortController;
  private readonly leaders = signal<CategoryLeaders>([]);
  protected readonly groups = computed(() => {
    const entries = this.leaders().map((leader, index) => ({ leader, index }));
    return [
      { title: 'Hitting', entries: entries.filter(({ leader }) => leader.group === 'hitting') },
      { title: 'Pitching', entries: entries.filter(({ leader }) => leader.group === 'pitching') },
    ];
  });
  protected readonly message = signal('Loading category leaders…');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.abort());
    afterNextRender(() => void this.load(true));
  }

  protected changeSeason(value: string) {
    this.season.set(Number(value));
    void this.load();
  }

  protected changeMode(value: string) {
    this.mode.set(value === 'week' ? 'week' : 'season');
    void this.load();
  }

  protected changeWeek(number: number) {
    this.period.set(this.periods().find(item => item.number === number) ?? null);
    void this.load(false, true);
  }

  protected stepWeek(direction: number) {
    const neighbor = this.periods()[this.index() + direction];
    if (neighbor) this.changeWeek(neighbor.number);
  }

  private async load(initial = false, keepSchedule = false) {
    this.request?.abort();
    const { signal } = (this.request = new AbortController());
    this.leaders.set([]);
    this.rosterDate.set(null);
    this.message.set('Loading category leaders…');
    if (!keepSchedule) {
      this.periods.set([]);
      this.period.set(null);
    }
    try {
      const now = Date.now();
      if (initial && this.weeklyEnabled) {
        const year = new Date(now).getFullYear();
        const periods = await this.data.schedule(year, signal).catch(() => []);
        if (signal.aborted) return;
        const active = periods.find(item => Date.parse(item.startsAt) <= now && now < Date.parse(item.endsAt));
        if (periods.length && now < Date.parse(periods[0].startsAt)) this.season.set(year - 1);
        if (active) {
          this.season.set(year);
          this.mode.set('week');
          this.periods.set(periods);
          this.period.set(active);
          keepSchedule = true;
        }
      }
      const season = this.season();
      if (this.mode() === 'season') {
        const leaders = await this.data.load(signal, season);
        if (signal.aborted) return;
        this.leaders.set(leaders);
        this.message.set(leaders.every(entry => entry.value === 'N/A')
          ? 'MLB category leaders are unavailable for this season.' : '');
        return;
      }
      if (!keepSchedule) {
        const periods = await this.data.schedule(season, signal);
        if (signal.aborted) return;
        this.periods.set(periods);
        this.period.set(periods.find(item => Date.parse(item.startsAt) <= now && now < Date.parse(item.endsAt))
          ?? periods.filter(item => Date.parse(item.endsAt) <= now).pop() ?? periods[0] ?? null);
      }
      const period = this.period();
      if (!period) {
        this.message.set('Fantasy week data is unavailable for this season.');
        return;
      }
      const result = await this.data.loadPeriod(season, period.number, signal);
      if (signal.aborted) return;
      this.leaders.set(result.leaders);
      this.rosterDate.set(result.currentRoster?.observedOn ?? null);
      this.message.set(result.leaders.length ? '' : 'MLB statistics are unavailable for this fantasy week.');
    } catch {
      if (!signal.aborted) this.message.set('MLB category leaders could not load right now.');
    }
  }
}
