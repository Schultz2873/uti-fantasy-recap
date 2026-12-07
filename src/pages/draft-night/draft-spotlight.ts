import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DraftNightState } from './draft-night-state';

@Component({
  selector: '[uti-draft-spotlight]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './draft-spotlight.html',
})
export class DraftSpotlight {
  protected readonly draft = inject(DraftNightState);
}
