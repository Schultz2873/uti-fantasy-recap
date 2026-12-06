import { ChangeDetectionStrategy, Component, ElementRef, signal, viewChildren } from '@angular/core';

@Component({
  selector: 'uti-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './league-contract-page.html',
  host: { '(window:hashchange)': 'selectFromHash()' },
})
export class LeagueContractPage {
  protected readonly tabs = [
    { id: 'money', label: 'Money' },
    { id: 'rosters', label: 'Draft & Rosters' },
    { id: 'waivers', label: 'Waivers' },
    { id: 'competitions', label: 'Side Pools' },
    { id: 'season', label: 'Season' },
    { id: 'voting', label: 'Voting & Conduct' },
  ] as const;
  private readonly buttons = viewChildren<ElementRef<HTMLButtonElement>>('tabButton');
  protected readonly selected = signal(this.tabFromHash());

  protected selectFromHash() {
    this.selected.set(this.tabFromHash());
  }

  protected select(id: typeof this.tabs[number]['id']) {
    this.selected.set(id);
    history.replaceState(null, '', `#${id}`);
  }

  protected moveTab(event: KeyboardEvent) {
    const buttons = this.buttons();
    const current = buttons.findIndex(button => button.nativeElement === event.target);
    if (current < 0) return;
    const count = this.tabs.length;
    let next: number;
    switch (event.key) {
      case 'ArrowRight': next = (current + 1) % count; break;
      case 'ArrowLeft': next = (current + count - 1) % count; break;
      case 'Home': next = 0; break;
      case 'End': next = count - 1; break;
      default: return;
    }
    event.preventDefault();
    this.select(this.tabs[next].id);
    buttons[next].nativeElement.focus();
  }

  private tabFromHash() {
    return this.tabs.find(tab => `#${tab.id}` === location.hash)?.id ?? this.tabs[0].id;
  }
}
