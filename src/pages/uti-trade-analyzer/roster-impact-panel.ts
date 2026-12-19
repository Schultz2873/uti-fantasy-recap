import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { rosterGrade, rosterBands, marketComparison, packageScore, evaluateRoster, hypotheticalPlan, placementAllowed, toggleDrop, labels, destinationOf, pools, type Exchange, type Pool } from './roster-impact';

@Component({
  selector: 'uti-roster-impact',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './roster-impact-panel.html',
  styleUrl: './roster-impact-panel.css',
})
export class RosterImpactPanel {
  readonly exchanges = input.required<Exchange[]>();
  readonly plans = linkedSignal(() => this.exchanges().map(() => hypotheticalPlan()));
  readonly grade = rosterGrade;
  readonly bands = rosterBands;
  readonly market = computed(()=>{
    const [a,b] = this.exchanges().map(t=>packageScore(t.sends));
    const comparison = marketComparison(a,b);
    return comparison && {...comparison,a,b,percent: (comparison.gap*100).toFixed(2)};
  });

  readonly placementAllowed = placementAllowed;
  readonly pools = pools;
  readonly labels = labels;
  readonly destinationOf = destinationOf;
  readonly sides = computed(() => this.exchanges().map((trade,i) => {
    const plan=this.plans()[i];
    const assessment=evaluateRoster(trade,plan);
    const required=assessment?.groups.reduce((n,g)=>n+g.required,0) ?? 0;
    const gained=(assessment?.regular.openAfter ?? 0)-(assessment?.regular.open ?? 0);
    return {trade,plan,assessment,required,gained};
  }));
  readonly hasCuts = computed(()=>this.sides().some(side=>side.required));

  assign(i:number,id:string,value:string) {
    const key=pools.find(k=>k===value);
    if (!key) return;
    this.plans.update(plans=>plans.map((p,j)=>i===j ?
      {...hypotheticalPlan(),assigned:{...p.assigned,[id]:key}} : p));
  }

  toggle(i:number,key:Pool,id:string) {
    const group=this.sides()[i].assessment?.groups.find(g=>g.key===key);
    if (group) this.plans.update(plans=>plans.map((p,j)=>i===j ? toggleDrop(p,group,id) : p));
  }

  reset(i:number,key:Pool) {
    this.plans.update(plans=>plans.map((p,j)=>i===j ? {...p,edits:{...p.edits,[key]:undefined}} : p));
  }

  signed(value: number | null) {
    return value == null ? 'Pending' : (value > 0 ? '+' : '') + value.toFixed(2);
  }
}
