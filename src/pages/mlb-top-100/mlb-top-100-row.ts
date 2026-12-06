import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { Prospect } from './mlb-top-100-data';

export interface ProspectRow {
  prospect: Prospect;
  owner: string;
  hasOwner: boolean;
  owned: boolean;
  logo: string;
  initials: string;
}

@Component({
  selector: 'tr[uti-prospect-row]',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mlb-top-100-row.html',
  host: { '[class.owned-row]': 'row().owned' },
})
export class MlbTop100Row {
  readonly row = input.required<ProspectRow>();
  readonly ownershipChange = output<boolean>();
}
