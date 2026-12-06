import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { CategoryLeaderCard } from './category-leader-card';
import { CategoryLeadersData, type CategoryLeaders } from './category-leaders-data';

@Component({
  selector: '[uti-category-leaders]',
  standalone: true,
  imports: [CategoryLeaderCard],
  providers: [CategoryLeadersData],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './category-leaders-panel.html',
  host: { '[hidden]': 'noStats()' },
})
export class CategoryLeadersPanel {
  private readonly data = inject(CategoryLeadersData);
  protected readonly season = this.data.season;
  protected readonly leaders = signal<CategoryLeaders>([]);
  protected readonly message = signal('Loading category leaders…');
  protected readonly noStats = signal(false);

  constructor() {
    const controller = new AbortController();
    inject(DestroyRef).onDestroy(() => controller.abort());
    afterNextRender(() => void this.load(controller.signal));
  }

  private async load(signal: AbortSignal) {
    try {
      const leaders = await this.data.load(signal);
      if (signal.aborted) return;
      this.noStats.set(leaders.every(entry => entry.value === 'N/A'));
      this.leaders.set(leaders);
      this.message.set('');
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      this.message.set('MLB category leaders could not load right now.');
    }
  }
}
