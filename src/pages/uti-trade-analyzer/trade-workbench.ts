import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { mlbHeadshot } from '../../shared/player-headshot';
import type { Player } from './trade-analyzer-data';
import { getPlayerKey, isDraftPick, TEAM_NEEDS } from './trade-analyzer-model';
import { SIDES, TradeAnalyzerState, type Side } from './trade-analyzer-state';
import { LEAGUE_API_CONFIG } from '../../shared/league-api/league-api';
import { assessSide, hypotheticalPlan, replaceDrop, packageScore, type Pool } from './roster-impact';
import { DropReplacement } from './drop-replacement';
import { RosterImpactPanel } from './roster-impact-panel';
import { bands, marketOffer, ownerImpact, valueGrades } from './trade-grades';

@Component({
  selector: 'uti-trade-workbench',
  imports: [DecimalPipe, NgTemplateOutlet, DropReplacement, RosterImpactPanel],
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
  readonly dynasty = computed(() => this.s.scoreMode() === 'dynasty');
  private readonly enabled = inject(LEAGUE_API_CONFIG).rosterImpactPreview === true;
  readonly preview = computed(() => this.enabled && this.dynasty());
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
    const values = SIDES.map(side => marketOffer(this.s.package(side), this.dynasty()));
    return SIDES.map((side, i) => {
      const a = side === 'sideA';
      const other = a ? 'sideB' : 'sideA';
      const players = this.s.package(side);
      return {
        side, players, otherId: this.s.teamId(other), recipient: this.s.team(other),
        ...values[i], total: this.preview() ? packageScore(players) ?? 0 : values[i].total,
        raw: values[i].total, extra: values[i].slots - values[1-i].slots,
        picks: this.s.search(side, '').filter(isDraftPick),
      };
    });
  });
  readonly ready = computed(() => this.offers().every(o => o.players.length));
  readonly grades = computed(() => {
    const [a, b] = this.offers();
    return valueGrades(a.total, b.total, this.ready() && !a.missing && !b.missing);
  });
  readonly bands = bands;
  readonly space = computed(() => {
    const offer = this.offers().find(o => o.extra > 0);
    if (!this.ready() || !offer) return null;
    const owner = offer.side === 'sideA' ? 'sideB' : 'sideA';
    const traded = new Set(this.offers().flatMap(o => o.players.map(getPlayerKey)));
    const retained = this.s.search(owner, '').filter(p => !isDraftPick(p) && !traded.has(getPlayerKey(p)));
    return {
      team: offer.recipient, extra: offer.extra, owner, retained,
      choices: Array.from({length: offer.extra}, (_, i) => i + 1),
      eligible: new Map(retained.map(p => [getPlayerKey(p), p])),
    };
  });
  // Changing either package, team or mode invalidates prior capacity assumptions.
  readonly required = linkedSignal({source: this.space, computation: () => -1});
  readonly cuts = linkedSignal(() => Array<string>(Math.max(0, this.required())).fill(''));
  readonly impact = computed(() => {
    const space = this.space();
    const grades = this.grades();
    if (!space || !grades || !this.dynasty()) return null;
    return ownerImpact(space.owner === 'sideA' ? grades.net : -grades.net,
      this.required(), this.cuts(), space.eligible);
  });

  chooseCut(index: number, key: string) {
    const space = this.space();
    if (!space || index < 0 || index >= this.required() ||
        (key && (!space.eligible.has(key) || this.cuts().includes(key)))) return;
    this.cuts.update(keys => keys.map((current, i) => i === index ? key : current));
  }

  readonly matches = computed(() => {
    const side = this.s.searchSide();
    return side ? this.s.search(side, this.s.query(side)).filter(p => !isDraftPick(p)) : [];
  });

  initials(p: Player) {
    return p.name.split(' ').slice(0, 2).map(word => word[0]).join('');
  }

  lostPositions(side: Side) {
    const positions = (team: Side) => this.s.package(team).flatMap(p => isDraftPick(p) ? [] : p.positions ?? []);
    const incoming = new Set(positions(side));
    return [...new Set(positions(side === 'sideA' ? 'sideB' : 'sideA'))]
      .filter(pos => !incoming.has(pos) && !['UT', 'UTIL'].includes(pos));
  }

  needs(p: Player, recipient: string) {
    return (TEAM_NEEDS[recipient] ?? []).filter(k => (p.categoryScores?.[k] ?? 0) >= 60)
      .map(k => k + ' ' + p.categoryScores![k]).join(' · ');
  }

  closeOnExit(event: FocusEvent) {
    if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) this.s.closeSearch();
  }
}
