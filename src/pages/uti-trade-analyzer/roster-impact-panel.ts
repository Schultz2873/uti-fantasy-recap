import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { rosterGrade, marketComparison, packageScore, type assessSide } from './roster-impact';

@Component({
  selector: 'uti-roster-impact',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './roster-impact-panel.html',
  styleUrl: './roster-impact-panel.css',
})
export class RosterImpactPanel {
  readonly sides = input.required<ReturnType<typeof assessSide>[]>();
  readonly grade = rosterGrade;
  readonly market = computed(()=>{
    const [a,b] = this.sides().map(side=>packageScore(side.trade.sends));
    return marketComparison(a,b);
  });
  readonly hasCuts = computed(()=>this.sides().some(side=>side.required));

  signed(value: number | null) {
    return value == null ? 'Pending' : (value > 0 ? '+' : '') + value.toFixed(2);
  }
}
