import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RobotLockerState } from './robot-locker-state';

@Component({
  selector: '[uti-robot-preview]',
  standalone: true,
  templateUrl: './robot-preview.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class RobotPreview {
  protected readonly state = inject(RobotLockerState);
}
