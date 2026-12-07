import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DraftNightState } from './draft-night-state';

@Component({
  selector: '[uti-draft-recent-picks]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './draft-recent-picks.html',
})
export class DraftRecentPicks {
  protected readonly draft = inject(DraftNightState);
}
