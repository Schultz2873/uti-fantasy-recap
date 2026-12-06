import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { HomeDashboardData } from './home-dashboard-data';
import { HomeTeamLink, HomeTeamPhoto } from './home-team';

@Component({
  selector: '[uti-home-draft-order]',
  standalone: true,
  imports: [HomeTeamLink, HomeTeamPhoto],
  templateUrl: './home-draft-order.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[hidden]': '!data.showDraft' },
})
export class HomeDraftOrder {
  protected readonly data = inject(HomeDashboardData);
  private readonly now = signal(Date.now());
  private readonly dates = [
    { id: 'draftDayCountdown', label: 'Draft Day', date: this.data.draft?.draftDay },
    { id: 'openingDayCountdown', label: 'Opening Day', date: this.data.draft?.openingDay },
  ].map(row => ({
    ...row, start: row.date ? new Date(`${row.date}T00:00:00`) : null,
  }));
  protected readonly countdowns = computed(() => this.dates.map(({ id, label, start }) => {
    if (!start || !Number.isFinite(start.getTime())) return { id, label, remaining: 'TBD', date: '' };
    let seconds = Math.floor((start.getTime() - this.now()) / 1000);
    const date = start.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    if (seconds <= 0) return { id, label, remaining: '', date };
    const units = [['d', 86400], ['h', 3600], ['m', 60], ['s', 1]] as const;
    const remaining = units.map(([unit, size]) => {
      const amount = Math.floor(seconds / size);
      seconds %= size;
      return (unit === 'd' ? String(amount) : String(amount).padStart(2, '0')) + unit;
    }).join(' ');
    return { id, label, remaining, date };
  }));

  constructor() {
    const destroy = inject(DestroyRef);
    const lastDate = Math.max(...this.dates.map(row => row.start?.getTime() || 0));
    if (!this.data.showDraft || lastDate <= this.now()) return;
    const timer = setInterval(() => {
      this.now.set(Date.now());
      if (this.now() >= lastDate) clearInterval(timer);
    }, 1000);
    destroy.onDestroy(() => clearInterval(timer));
  }
}
