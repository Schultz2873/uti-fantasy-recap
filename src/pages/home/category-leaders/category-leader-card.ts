import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import type { CategoryLeaders } from './category-leaders-data';

@Component({
  selector: 'li[uti-category-leader-card]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './category-leader-card.html',
})
export class CategoryLeaderCard {
  readonly leader = input.required<CategoryLeaders[number]>();
  private readonly tie = signal(0);
  protected readonly tieIndex = computed(() => this.tie() % this.leader().players.length);
  protected readonly player = computed(() => this.leader().players[this.tieIndex()]);

  protected nextPlayer() {
    this.tie.set((this.tieIndex() + 1) % this.leader().players.length);
  }
}
