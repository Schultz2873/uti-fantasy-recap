import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { HomeDashboardData } from './home-dashboard-data';
import { HomeTeamLink, HomeTeamPhoto } from './home-team';

@Component({
  selector: '[uti-home-featured-recap]',
  standalone: true,
  imports: [HomeTeamLink, HomeTeamPhoto],
  templateUrl: './home-featured-recap.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.is-championship]': '!!data.scoreboard?.champion' },
})
export class HomeFeaturedRecap {
  readonly spotlight = input(false);
  protected readonly data = inject(HomeDashboardData);
  protected readonly confetti = Array.from({ length: 18 });
}
