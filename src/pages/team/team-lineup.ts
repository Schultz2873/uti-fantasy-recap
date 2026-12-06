import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { afterEveryRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { buildLineup, type LineupPlayer, type LineupSnapshots, TIERS } from './team-lineup-data';

@Component({
  selector: 'section[utiTeamLineup]',
  standalone: true,
  imports: [NgTemplateOutlet],
  templateUrl: './team-lineup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:resize)': 'keepChipsInField()' },
})
export class TeamLineup {
  readonly team = input.required<string>({ alias: 'utiTeamLineup' });
  private readonly snapshots = inject(DOCUMENT).defaultView as (Window & LineupSnapshots) | null;
  private readonly field = viewChild.required<ElementRef<HTMLElement>>('field');
  private readonly selection = signal<LineupPlayer | null>(null);
  protected readonly tiers = TIERS;
  protected readonly lineup = computed(() => buildLineup(this.team(), this.snapshots ?? {}));
  protected readonly selected = computed(() => {
    const player = this.selection();
    const lineup = this.lineup();
    if (!player) return null;
    return lineup.fieldSlots.some(spot => spot.player === player) ||
      [...lineup.sides, ...lineup.bench].some(group => group.players.includes(player)) ? player : null;
  });
  private renderedLineup?: ReturnType<typeof buildLineup>;

  constructor() {
    afterEveryRender(() => {
      const lineup = this.lineup();
      if (this.renderedLineup === lineup) return;
      this.renderedLineup = lineup;
      this.keepChipsInField();
    });
  }

  protected select(player: LineupPlayer) {
    this.selection.set(player);
  }

  protected keepChipsInField() {
    const field = this.field().nativeElement;
    const box = field.getBoundingClientRect();
    field.querySelectorAll<HTMLElement>('.spot').forEach(chip => {
      chip.style.marginLeft = '0px';
      const rect = chip.getBoundingClientRect();
      const shift = rect.left < box.left + 2 ? box.left + 2 - rect.left : rect.right > box.right - 2 ? box.right - 2 - rect.right : 0;
      if (shift) chip.style.marginLeft = `${shift}px`;
    });
  }
}
