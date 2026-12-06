import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { cornerstoneBanner } from './team-cornerstone-data';

@Component({
  selector: 'section[utiTeamCornerstones]',
  standalone: true,
  templateUrl: './team-cornerstones.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamCornerstones {
  readonly team = input.required<string>({ alias: 'utiTeamCornerstones' });
  private readonly snapshots = inject(DOCUMENT).defaultView as (Window & Parameters<typeof cornerstoneBanner>[1]) | null;
  protected readonly banner = computed(() => this.team() ? cornerstoneBanner(this.team(), this.snapshots ?? {}) : null);
  private readonly missingPhotos = signal(new Set<string>());

  protected available(src: string) {
    return src && !this.missingPhotos().has(src);
  }

  protected photoUnavailable(src: string) {
    this.missingPhotos.update(photos => new Set(photos).add(src));
  }
}
