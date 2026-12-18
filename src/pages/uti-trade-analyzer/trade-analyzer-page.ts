import { afterNextRender, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { TradeAnalyzerData, type Player, type ScoreMode } from './trade-analyzer-data';
import { formatAssetType, formatCategory, getPlayerKey, getTopCategories, isDraftPick } from './trade-analyzer-model';
import { LEAGUE_API_CONFIG } from '../../shared/league-api/league-api';
import { TradeWorkbench } from './trade-workbench';
import { TradeAnalyzerSide } from './trade-analyzer-side';
import { SIDES, TradeAnalyzerState } from './trade-analyzer-state';

@Component({
  selector: 'uti-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TradeAnalyzerSide, TradeWorkbench],
  providers: [TradeAnalyzerData, TradeAnalyzerState],
  templateUrl: './trade-analyzer-page.html',
  host: {
    '(document:click)': 'closeOutsideSearch($event)',
  },
})
export class TradeAnalyzerPage {
  protected readonly preview = inject(LEAGUE_API_CONFIG).tradeRoster;
  protected readonly state = inject(TradeAnalyzerState);
  protected readonly sides = SIDES;
  protected readonly key = getPlayerKey;
  protected readonly assetType = formatAssetType;
  protected readonly isPick = isDraftPick;

  constructor() {
    afterNextRender(() => void this.state.load());
  }

  protected setMode(mode: string) {
    this.state.setScoreMode(mode as ScoreMode);
  }

  protected closeOutsideSearch(event: MouseEvent) {
    if (event.target instanceof Element && !event.target.closest('.player-search-wrap')) {
      this.state.closeSearch();
    }
  }

  protected categories(player: Player) {
    return isDraftPick(player)
      ? `${player.draftYear} • Round ${player.draftRound}`
      : getTopCategories(player).map(item => formatCategory(item.category)).join(' · ');
  }
}
