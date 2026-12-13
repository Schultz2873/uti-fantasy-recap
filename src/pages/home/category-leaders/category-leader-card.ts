import { PlayerPhotoResolver } from '../../../shared/player-photo-resolver';
import { RouterLink } from '@angular/router';
import { TeamProfileDirectory } from '../../../shared/team-profile-directory';
import { mlbHeadshot, mlbHeadshotPlaceholder } from '../../../shared/player-headshot';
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
  private readonly photos = inject(PlayerPhotoResolver);
  private readonly profiles = inject(TeamProfileDirectory);
  protected readonly ownerQuery = computed(() => this.profiles.profileQuery(this.player().owner));

  constructor() {
    void this.profiles.load();
  }

  readonly leader = input.required<CategoryLeaders[number]>();
  private readonly tie = signal(0);
  protected readonly tieIndex = computed(() => this.tie() % this.leader().players.length);
  protected readonly player = computed(() => this.leader().players[this.tieIndex()]);

  private readonly failedPhotos = signal<ReadonlySet<string>>(new Set());
  protected readonly photo = computed(() => {
    const { id, photo: url } = this.player();
    const licensed = this.photos.photo(id);
    if (licensed && !this.failedPhotos().has(licensed.url)) return licensed.url;
    if (!url || !this.failedPhotos().has(url)) return url;
    if (id) {
      const official = mlbHeadshot(id, 120);
      if (!this.failedPhotos().has(official)) return official;
    }
    return this.failedPhotos().has(mlbHeadshotPlaceholder) ? undefined : mlbHeadshotPlaceholder;
  });

  protected photoUnavailable(src: string) {
    this.failedPhotos.update(failed => new Set(failed).add(src));
  }

  protected nextPlayer() {
    this.tie.set((this.tieIndex() + 1) % this.leader().players.length);
  }
}
