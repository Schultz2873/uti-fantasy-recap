import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { HomeDashboardData } from './home-dashboard-data';
import { HomeTeamLink, HomeTeamPhoto } from './home-team';

@Component({
  selector: '[uti-home-standings]',
  standalone: true,
  imports: [HomeTeamLink, HomeTeamPhoto],
  templateUrl: './home-standings.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[hidden]': 'data.showDraft' },
})
export class HomeStandings {
  protected readonly data = inject(HomeDashboardData);
}
