import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: '[uti-draft-spotlight]',
  standalone: true,
  templateUrl: '../../generated/draft-spotlight.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class DraftSpotlight {}

@Component({
  selector: '[uti-draft-available-players]',
  standalone: true,
  templateUrl: '../../generated/draft-available-players.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class DraftAvailablePlayers {}

@Component({
  selector: '[uti-draft-board]',
  standalone: true,
  templateUrl: '../../generated/draft-board.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class DraftBoard {}

@Component({
  selector: '[uti-draft-recent-picks]',
  standalone: true,
  templateUrl: '../../generated/draft-recent-picks.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class DraftRecentPicks {}

@Component({
  selector: '[uti-draft-commissioner]',
  standalone: true,
  templateUrl: '../../generated/draft-commissioner.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class DraftCommissioner {}

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [DraftSpotlight, DraftAvailablePlayers, DraftBoard, DraftRecentPicks, DraftCommissioner],
  templateUrl: '../../generated/draft-night.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  preserveWhitespaces: true,
})
export class DraftNightPage {}
