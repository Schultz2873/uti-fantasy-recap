import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { afterEveryRender, afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, input, signal, viewChild } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { LeagueApi } from '../../shared/league-api/league-api';
import {
  battingMetrics, battingRates, historyMaxima, MLB_SEASONS, pitchingInnings, pitchingMetrics, pitchingRates,
  playerHistory, playerStats, sharePlayerStats, statsObservations,
} from './team-player-stats';
import { buildLineup, type LineupPlayer, type LineupSnapshots, TIERS } from './team-lineup-data';

@Component({
  selector: 'section[utiTeamLineup]',
  standalone: true,
  imports: [DatePipe, NgTemplateOutlet],
  templateUrl: './team-lineup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:resize)': 'keepChipsInField()' },
})
export class TeamLineup {
  readonly team = input.required<string>({ alias: 'utiTeamLineup' });
  readonly snapshots = input.required<LineupSnapshots>();
  readonly sourceNotice = input.required<string>();
  private readonly field = viewChild.required<ElementRef<HTMLElement>>('field');
  private readonly card = viewChild.required<ElementRef<HTMLElement>>('playerCard');
  private readonly statsDialog = viewChild<ElementRef<HTMLDialogElement>>('statsDialog');
  private readonly injector = inject(Injector);
  private readonly api = sharePlayerStats(inject(LeagueApi));
  private readonly selection = signal<LineupPlayer | null>(null);
  protected readonly tiers = TIERS;
  protected readonly lineup = computed(() => buildLineup(this.team(), this.snapshots()));
  protected readonly selected = computed(() => {
    const player = this.selection();
    const lineup = this.lineup();
    if (!player) return null;
    return lineup.fieldSlots.some(spot => spot.player === player) ||
      [...lineup.sides, ...lineup.bench].some(group => group.players.includes(player)) ? player : null;
  });
  protected readonly mlbSeasons = MLB_SEASONS;
  protected readonly mlbSeason = signal<number>(MLB_SEASONS[0]);
  protected readonly battingMetrics = battingMetrics;
  protected readonly pitchingMetrics = pitchingMetrics;
  protected readonly battingRates = battingRates;
  protected readonly pitchingRates = pitchingRates;
  protected readonly pitchingInnings = pitchingInnings;
  protected readonly statsOpen = signal(false);
  protected readonly allTotals = signal(false);
  protected readonly historyOpen = signal(false);
  protected readonly statsObservations = statsObservations;
  private readonly statsRequest = computed(() => {
    const player = this.selected();
    return this.statsOpen() && player?.mlbId ? { mlbId: player.mlbId, season: this.mlbSeason() } : null;
  });
  private readonly statsResult = toSignal(playerStats(toObservable(this.statsRequest), this.api));
  protected readonly stats = computed(() => {
    const result = this.statsResult();
    return result?.request === this.statsRequest() ? result : null;
  });
  private readonly historyRequest = computed(() => {
    const player = this.selected();
    return this.statsOpen() && this.historyOpen() && player?.mlbId ? { mlbId: player.mlbId } : null;
  });
  private readonly historyResult = toSignal(playerHistory(toObservable(this.historyRequest), this.api));
  protected readonly history = computed(() => {
    const result = this.historyResult();
    return result && result.request === this.historyRequest()
      ? {
          rows: result.rows,
          maxima: historyMaxima(result.rows),
          showBatting: result.rows.some(row => row.batting.status !== 'empty'),
          showPitching: result.rows.some(row => row.pitching.status !== 'empty'),
        }
      : null;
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

  protected openStats(trigger: HTMLButtonElement) {
    const dialog = this.statsDialog()?.nativeElement;
    if (!dialog || dialog.open) return;
    trigger.focus({ preventScroll: true });
    dialog.showModal();
    this.statsOpen.set(true);
  }

  protected navigateStatsTabs(event: KeyboardEvent) {
    const key = event.key;
    if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return;
    event.preventDefault();
    const showHistory = key === 'End' || (key !== 'Home' && !this.historyOpen());
    this.historyOpen.set(showHistory);
    const buttons = (event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons[showHistory ? 1 : 0].focus();
  }

  protected resetStats() {
    this.statsOpen.set(false);
    this.allTotals.set(false);
    this.historyOpen.set(false);
  }

  protected select(player: LineupPlayer, event: MouseEvent) {
    if (this.selected() !== player) {
      this.statsDialog()?.nativeElement.close();
      this.resetStats();
    }
    this.selection.set(player);
    const trigger = event.currentTarget as HTMLButtonElement;
    afterNextRender({
      write: () => {
        if (this.selected() !== player) return;
        if (player.mlbId) {
          this.openStats(trigger);
          return;
        }
        const card = this.card().nativeElement;
        if (event.detail === 0) card.focus({ preventScroll: true });
        const reducedMotion = card.ownerDocument.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches;
        card.scrollIntoView({ block: 'start', behavior: reducedMotion ? 'instant' : 'smooth' });
      },
    }, { injector: this.injector });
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
