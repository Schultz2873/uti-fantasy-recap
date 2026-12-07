import { ChangeDetectionStrategy, Component, inject, output } from '@angular/core';
import { DraftNightState } from './draft-night-state';

@Component({
  selector: '[uti-draft-available-players]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './draft-available-players.html',
})
export class DraftAvailablePlayers {
  protected readonly draft = inject(DraftNightState);
  readonly selectPlayer = output<string>();
}
