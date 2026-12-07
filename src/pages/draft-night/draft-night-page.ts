import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, signal, viewChild } from '@angular/core';
import { DraftAvailablePlayers } from './draft-available-players';
import { DraftBoard } from './draft-board';
import { DraftCommissioner } from './draft-commissioner';
import { DraftNightState } from './draft-night-state';
import { DraftRecentPicks } from './draft-recent-picks';
import { DraftSpotlight } from './draft-spotlight';

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [DraftSpotlight, DraftAvailablePlayers, DraftBoard, DraftRecentPicks, DraftCommissioner],
  providers: [DraftNightState],
  templateUrl: './draft-night-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DraftNightPage {
  protected readonly draft = inject(DraftNightState);
  protected readonly expanded = signal(false);
  private readonly document = inject(DOCUMENT);
  private readonly commissioner = viewChild(DraftCommissioner);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('reveal');

  constructor() {
    const body = this.document.body;
    body.classList.toggle('display', this.draft.display);
    effect(() => body.classList.toggle('board-expanded', this.expanded()));
    effect(cleanup => {
      const pick = this.draft.reveal();
      const dialog = this.dialog()?.nativeElement;
      if (!pick || !dialog) return;
      if (!dialog.open) dialog.showModal();
      const timer = setTimeout(() => dialog.close(), 6500);
      cleanup(() => clearTimeout(timer));
    });
    inject(DestroyRef).onDestroy(() => body.classList.remove('display', 'board-expanded'));
  }

  protected selectPlayer(name: string) {
    this.commissioner()?.choose(name);
  }

  protected async fullscreen() {
    try {
      if (this.document.fullscreenElement) await this.document.exitFullscreen();
      else await this.document.documentElement.requestFullscreen();
    } catch {
      this.draft.message.set('Fullscreen is unavailable in this browser.');
    }
  }
}

