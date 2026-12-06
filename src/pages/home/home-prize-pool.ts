import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { HomeDashboardData } from './home-dashboard-data';

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

@Component({
  selector: '[uti-home-prize-pool]',
  standalone: true,
  templateUrl: './home-prize-pool.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[hidden]': '!data.showPrize' },
})
export class HomePrizePool {
  protected readonly data = inject(HomeDashboardData);
  private readonly prize = this.data.prize;
  protected readonly total = this.money(this.poolTotal());
  protected readonly parts = this.buildParts();
  protected readonly breakdown = this.parts.map(part => `${this.money(part.amount)} ${part.label}`);
  protected readonly winner = this.prize.weeklyWinner;

  protected money(value: unknown) {
    if (!finite(value)) return '—';
    return new Intl.NumberFormat('en-US', {
      style: 'currency', currency: this.prize.currency || 'USD',
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    }).format(value);
  }

  private poolTotal() {
    const { currentTotal, basePool, waiverWireAdded, manualAdjustments } = this.prize;
    if (finite(currentTotal)) return currentTotal;
    if (!finite(basePool) || !finite(waiverWireAdded)) return undefined;
    return basePool + waiverWireAdded + (finite(manualAdjustments) ? manualAdjustments : 0);
  }

  private buildParts() {
    const adjustments = this.prize.adjustmentBreakdown?.length ? this.prize.adjustmentBreakdown
      : this.prize.manualAdjustments ? [{ label: 'other', amount: this.prize.manualAdjustments }] : [];
    return [
      { label: 'start', amount: this.prize.basePool, tone: 'base' },
      { label: 'waivers', amount: this.prize.waiverWireAdded, tone: 'waivers' },
      ...adjustments.map((part, index) => ({
        label: part.label.replace(/^added from /i, ''), amount: part.amount, tone: `extra-${index + 1}`,
      })),
    ].filter(part => finite(part.amount) && part.amount > 0);
  }
}
