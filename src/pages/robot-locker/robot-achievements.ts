import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RobotLockerState } from './robot-locker-state';

@Component({
  selector: '[uti-robot-achievements]',
  standalone: true,
  templateUrl: './robot-achievements.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class RobotAchievements {
  protected readonly state = inject(RobotLockerState);
}
