import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, inject, viewChild } from '@angular/core';
import { DraftNightState } from './draft-night-state';
import type { SetupField } from './draft-session';

@Component({
  selector: 'details[uti-draft-commissioner]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './draft-commissioner.html',
})
export class DraftCommissioner {
  protected readonly draft = inject(DraftNightState);
  private readonly document = inject(DOCUMENT);
  private readonly panel = inject<ElementRef<HTMLDetailsElement>>(ElementRef);
  private readonly playerInput = viewChild.required<ElementRef<HTMLInputElement>>('player');
  protected readonly setupFields: { field: SetupField; label: string; aria: string; max?: number }[] = [
    { field: 'active', label: 'Active', aria: 'active count', max: 30 },
    { field: 'minor', label: 'Minors', aria: 'minor count', max: 7 },
    { field: 'purchases', label: '$10 fund purchases', aria: 'additional fund purchases' },
  ];

  choose(name: string) {
    this.panel.nativeElement.open = true;
    const field = this.playerInput().nativeElement;
    field.value = name;
    field.focus();
  }

  protected record(event: Event, player: HTMLInputElement, winner: string, amount: string, eligible: HTMLInputElement) {
    event.preventDefault();
    if (this.draft.record(player.value, winner, amount, eligible.checked)) {
      player.value = '';
      eligible.checked = false;
    }
  }

  protected async restore(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (this.draft.display || !file) return;
    try {
      const session = this.draft.parseSession(await file.text());
      if (this.document.defaultView?.confirm('Replace this draft session with the backup? You can undo this action.')) {
        this.draft.restore(session);
      }
    } catch {
      this.draft.message.set('This file is not a valid backup for this draft.');
    } finally {
      input.value = '';
    }
  }

  protected exportBackup() {
    const blob = new Blob([JSON.stringify(this.draft.session(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = this.document.createElement('a');
    link.href = url;
    link.download = `uti-draft-${this.draft.season}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
