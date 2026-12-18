import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { rosterGrade, rosterBands, marketComparison, packageScore, evaluateRoster, initialPlan, labels, destinationOf, pools, type Exchange, type Plan, type Pool } from './roster-impact';

@Component({
  selector: 'uti-roster-impact',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './roster-impact-panel.html',
  styleUrl: './roster-impact-panel.css',
})
export class RosterImpactPanel {
  readonly exchanges = input.required<Exchange[]>();
  readonly plans = linkedSignal(() => this.exchanges().map(() => initialPlan()));
  readonly grade = rosterGrade;
  readonly bands = rosterBands;
  readonly market = computed(()=>{
    const [a,b] = this.exchanges().map(t=>packageScore(t.sends));
    const comparison = marketComparison(a,b);
    return comparison && {...comparison,a,b,percent: (comparison.gap*100).toFixed(2)};
  });

  confirmDrops(i:number, confirmed:boolean) {
    this.plans.update(plans=>plans.map((plan,index)=>i===index ? {...plan,confirmed} : plan));
  }

  readonly pools = pools;
  readonly labels = labels;
  readonly destinationOf = destinationOf;
  readonly sides = computed(() => this.exchanges().map((trade,i) => ({
    trade, plan:this.plans()[i], assessment:evaluateRoster(trade,this.plans()[i]),
  })));

  private change(i: number, update: (plan: Plan) => Plan) {
    this.plans.update(plans=>plans.map((plan,index)=>i === index ? {...update(plan),confirmed:false} : plan));
  }

  assign(i: number, id: string, value: string) {
    this.change(i,p=>{
      const assigned = {...p.assigned};
      const pool = pools.find(key=>key===value);
      if (pool) assigned[id]=pool;
      else delete assigned[id];
      return {...p,assigned,overrides:[]};
    });
  }

  confirm(i: number, id: string, checked: boolean) {
    this.change(i,p=>({...p,eligible:checked ? [...p.eligible,id] : p.eligible.filter(x=>x!==id),
      overrides:p.overrides.filter(x=>x!==id)}));
  }

  override(i: number, key: Pool, id: string, checked: boolean) {
    const group = this.sides()[i].assessment?.groups.find(g=>g.key===key);
    if (!group?.required || !group.eligible.some(p=>p.assetId===id)) return;
    this.change(i,p=>{
      const others = p.overrides.filter(x=>!group.eligible.some(q=>q.assetId===x));
      const same = p.overrides.filter(x=>x!==id && !others.includes(x));
      return {...p,overrides:[...others,...(checked ? [...same,id].slice(-group.required!) : same)]};
    });
  }

  signed(value: number | null) {
    return value == null ? 'Pending' : (value > 0 ? '+' : '') + value.toFixed(2);
  }
}
