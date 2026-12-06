import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RobotLockerState } from './robot-locker-state';

@Component({
  selector: '[uti-robot-matchup]',
  standalone: true,
  templateUrl: './robot-matchup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class RobotMatchup {
  protected readonly state = inject(RobotLockerState);
}
