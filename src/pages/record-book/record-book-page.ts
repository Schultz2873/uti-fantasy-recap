import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AllStarArchive, type AllStarTeam } from './all-star-archive';

interface RecordBookData {
  ALL_STAR_TEAMS?: readonly AllStarTeam[];
  TEAM_LOGOS?: Readonly<Record<string, string>>;
}

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [AllStarArchive],
  templateUrl: './record-book-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecordBookPage {
  private readonly data = window as Window & RecordBookData;
  protected readonly allStarTeams = this.data.ALL_STAR_TEAMS ?? [];
  protected readonly teamLogos = this.data.TEAM_LOGOS ?? {};
}
