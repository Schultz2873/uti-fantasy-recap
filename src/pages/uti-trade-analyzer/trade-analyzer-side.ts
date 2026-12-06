import { KeyValuePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { formatAssetType, formatCategory, getPlayerKey, getTopCategories, isDraftPick, TEAM_NAMES } from './trade-analyzer-model';
import { TradeAnalyzerState, type Side } from './trade-analyzer-state';

@Component({
  selector: 'section[utiTradeSide]',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [KeyValuePipe],
  templateUrl: './trade-analyzer-side.html',
  host: {
    class: 'trade-side',
    '[attr.aria-label]': 'label() + " sends"',
  },
})
export class TradeAnalyzerSide {
  readonly side = input.required<Side>({ alias: 'utiTradeSide' });
  protected readonly state = inject(TradeAnalyzerState);
  protected readonly teams = TEAM_NAMES;
  protected readonly label = computed(() => this.side() === 'sideA' ? 'Team A' : 'Team B');
  protected readonly key = getPlayerKey;
  protected readonly assetType = formatAssetType;
  protected readonly topCategories = getTopCategories;
  protected readonly category = formatCategory;
  protected readonly isPick = isDraftPick;

}
