import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DraftNightState } from './draft-night-state';

@Component({
  selector: '[uti-draft-board]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './draft-board.html',
})
export class DraftBoard {
  protected readonly draft = inject(DraftNightState);
}
