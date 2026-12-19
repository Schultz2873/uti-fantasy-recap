import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { mlbHeadshot } from '../../shared/player-headshot';
import type { Player } from './trade-analyzer-data';
import { getPlayerKey, isDraftPick } from './trade-analyzer-model';
import { SIDES, TradeAnalyzerState, type Side } from './trade-analyzer-state';
import { assessSide, hypotheticalPlan, replaceDrop, packageScore, type Pool } from './roster-impact';
import { DropReplacement } from './drop-replacement';
import { RosterImpactPanel } from './roster-impact-panel';
import { marketOffer } from './trade-grades';

@Component({
  selector: 'uti-trade-workbench',
  imports: [DropReplacement, RosterImpactPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trade-workbench.html',
  styleUrl: './trade-workbench.css',
})
export class TradeWorkbench {
  readonly s = inject(TradeAnalyzerState);
  readonly sides = SIDES;
  readonly key = getPlayerKey;
  readonly pick = isDraftPick;
  readonly photo = mlbHeadshot;
  readonly exchanges = computed(() => SIDES.map(side => ({
    team: this.s.team(side), teamId: this.s.teamId(side), before: this.s.fullRoster(side),
    sends: this.s.package(side), receives: this.s.package(side === 'sideA' ? 'sideB' : 'sideA'),
  })));
  private readonly plans = linkedSignal(()=>this.exchanges().map(()=>hypotheticalPlan()));
  readonly assessments = computed(()=>this.exchanges().map((trade,i)=>assessSide(trade,this.plans()[i])));

  replace(i:number,pool:Pool,current:string,replacement:string) {
    const group = this.assessments()[i].assessment?.groups.find(g=>g.key===pool);
    if (group) this.plans.update(plans=>plans.map((plan,j)=>i===j ? replaceDrop(plan,group,current,replacement) : plan));
  }

  readonly offers = computed(() => {
    return SIDES.map(side => {
      const players = this.s.package(side);
      return {
        side, players, otherId:this.s.teamId(side==='sideA'?'sideB':'sideA'),
        missing:marketOffer(players,true).missing, total:packageScore(players) ?? 0,
        picks:this.s.search(side,'').filter(isDraftPick),
      };
    });
  });
  readonly ready = computed(() => this.offers().every(o => o.players.length));
  readonly matches = computed(() => {
    const side = this.s.searchSide();
    return side ? this.s.search(side, this.s.query(side)).filter(p => !isDraftPick(p)) : [];
  });

  initials(p: Player) {
    return p.name.split(' ').slice(0, 2).map(word => word[0]).join('');
  }

  closeOnExit(event: FocusEvent) {
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) this.s.closeSearch();
  }
}
