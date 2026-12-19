import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TradeAnalyzerData } from './trade-analyzer-data';
import { TradeWorkbench } from './trade-workbench';
import { TradeAnalyzerState } from './trade-analyzer-state';

@Component({
  selector: 'uti-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TradeWorkbench],
  providers: [TradeAnalyzerData, TradeAnalyzerState],
  templateUrl: './trade-analyzer-page.html',
  host: {
    '(document:click)': 'closeOutsideSearch($event)',
  },
})
export class TradeAnalyzerPage {
  protected readonly state = inject(TradeAnalyzerState);
  constructor() {
    afterNextRender(() => void this.state.load());
  }

  protected closeOutsideSearch(event: MouseEvent) {
    if (event.target instanceof Element && !event.target.closest('.player-search-wrap')) {
      this.state.closeSearch();
    }
  }

}
