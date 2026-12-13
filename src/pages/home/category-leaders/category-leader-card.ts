import { RouterLink } from '@angular/router';
import { TeamProfileDirectory } from '../../../shared/team-profile-directory';
import { mlbHeadshotPlaceholder } from '../../../shared/player-headshot';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import type { CategoryLeaders } from './category-leaders-data';

@Component({
  selector: 'li[uti-category-leader-card]',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './category-leader-card.html',
})
export class CategoryLeaderCard {
  private readonly profiles = inject(TeamProfileDirectory);
  protected readonly ownerQuery = computed(() => this.profiles.profileQuery(this.player().owner));

  constructor() {
    void this.profiles.load();
  }

  readonly leader = input.required<CategoryLeaders[number]>();
  readonly photoRevision = input.required<number>();
  private readonly tie = signal(0);
  protected readonly tieIndex = computed(() => this.tie() % this.leader().players.length);
  protected readonly player = computed(() => this.leader().players[this.tieIndex()]);

  private readonly failedHeadshot = signal('');
  private readonly failedSilhouette = signal('');
  private readonly silhouette = computed(() => `${mlbHeadshotPlaceholder}?refresh=${this.photoRevision()}`);
  private readonly officialPhoto = computed(() => {
    const url = this.player().photo;
    return url ? `${url}?refresh=${this.photoRevision()}` : '';
  });

  protected readonly photo = computed(() => {
    const url = this.officialPhoto();
    if (url && this.failedHeadshot() !== url) return url;
    const silhouette = this.silhouette();
    return this.failedSilhouette() === silhouette ? undefined : silhouette;
  });

  protected photoUnavailable(src: string) {
    if (src === this.silhouette()) this.failedSilhouette.set(src);
    else if (src === this.officialPhoto()) this.failedHeadshot.set(src);
  }

  protected nextPlayer() {
    this.tie.set((this.tieIndex() + 1) % this.leader().players.length);
  }
}
