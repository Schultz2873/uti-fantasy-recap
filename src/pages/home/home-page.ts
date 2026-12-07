import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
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
  imports: [NgTemplateOutlet, HomeFeaturedRecap, HomeDraftOrder, HomeStandings, HomePrizePool, CategoryLeadersPanel, HomeRunChampion],
  providers: [HomeDashboardData],
  templateUrl: './home-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class HomePage {
  protected readonly data = inject(HomeDashboardData);
  private readonly mobile = matchMedia('(max-width: 600px)');
  protected readonly mobileAwards = signal(this.shouldShowAwards());

  constructor() {
    const update = () => this.mobileAwards.set(this.shouldShowAwards());
    this.mobile.addEventListener('change', update);
    inject(DestroyRef).onDestroy(() => this.mobile.removeEventListener('change', update));
  }

  private shouldShowAwards() {
    return this.mobile.matches && !!this.data.scoreboard?.champion;
  }
}
