import { ChangeDetectionStrategy, Component } from '@angular/core';
import { HomeRunChampion } from '../home-run-pool/home-run-champion';
import { CategoryLeadersPanel } from './category-leaders/category-leaders-panel';
import { HomeDashboardData } from './home-dashboard-data';
import { HomeDraftOrder } from './home-draft-order';
import { HomeFeaturedRecap } from './home-featured-recap';
import { HomePrizePool } from './home-prize-pool';
import { HomeStandings } from './home-standings';

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [HomeFeaturedRecap, HomeDraftOrder, HomeStandings, HomePrizePool, CategoryLeadersPanel, HomeRunChampion],
  providers: [HomeDashboardData],
  templateUrl: './home-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class HomePage {}
