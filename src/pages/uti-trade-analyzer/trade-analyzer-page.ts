import { DOCUMENT } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { TradeAnalyzerData } from './trade-analyzer-data';

interface AnalyzerView {
  init(load: TradeAnalyzerData['load']): Promise<void>;
}

@Component({
  selector: 'uti-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [TradeAnalyzerData],
  templateUrl: '../../generated/uti-trade-analyzer.html',
})
export class TradeAnalyzerPage {
  private readonly document = inject(DOCUMENT);
  private readonly data = inject(TradeAnalyzerData);
  protected readonly startupError = signal('');

  constructor() {
    afterNextRender(() => void this.start());
  }

  private async start() {
    try {
      const url = new URL('../scripts/trade-analyzer.mjs?v=angular-data-1', this.document.URL);
      const view: AnalyzerView = await import(url.href);
      await view.init(mode => this.data.load(mode));
    } catch (error) {
      console.error(error);
      this.startupError.set('The Trade Analyzer could not start. Refresh to try again.');
    }
  }
}
