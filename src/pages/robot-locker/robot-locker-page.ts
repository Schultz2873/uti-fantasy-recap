import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RobotPreview } from './robot-preview';
import { RobotInventory } from './robot-inventory';
import { RobotAchievements } from './robot-achievements';
import { RobotMatchup } from './robot-matchup';
import { RobotLockerState } from './robot-locker-state';

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [RobotPreview, RobotInventory, RobotAchievements, RobotMatchup],
  providers: [RobotLockerState],
  templateUrl: './robot-locker-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class RobotLockerPage {}
