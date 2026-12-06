import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: '[uti-home-featured-recap]',
  standalone: true,
  templateUrl: '../../generated/home-featured-recap.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class HomeFeaturedRecap {}

@Component({
  selector: '[uti-home-draft-order]',
  standalone: true,
  templateUrl: '../../generated/home-draft-order.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class HomeDraftOrder {}

@Component({
  selector: '[uti-home-standings]',
  standalone: true,
  templateUrl: '../../generated/home-standings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class HomeStandings {}

@Component({
  selector: '[uti-home-prize-pool]',
  standalone: true,
  templateUrl: '../../generated/home-prize-pool.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class HomePrizePool {}

@Component({
  selector: '[uti-home-category-leaders]',
  standalone: true,
  templateUrl: '../../generated/home-category-leaders.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class HomeCategoryLeaders {}

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [HomeFeaturedRecap, HomeDraftOrder, HomeStandings, HomePrizePool, HomeCategoryLeaders],
  templateUrl: '../../generated/index.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class HomePage {}
