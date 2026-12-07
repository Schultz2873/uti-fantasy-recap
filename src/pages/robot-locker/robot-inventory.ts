import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RobotLockerState } from './robot-locker-state';

@Component({
  selector: '[uti-robot-inventory]',
  standalone: true,
  templateUrl: './robot-inventory.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class RobotInventory {
  protected readonly state = inject(RobotLockerState);
}
