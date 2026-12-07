import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

export interface Prospect {
  readonly rank: number;
  readonly player: string;
  readonly position: string;
  readonly team: string;
  readonly level: string;
  readonly eta: string;
  readonly age: string;
  readonly heightWeight: string;
  readonly bats: string;
  readonly throws: string;
}

interface ProspectSnapshots {
  TOP_100_PLAYERS?: readonly Prospect[];
  FANTASY_OWNERS?: Readonly<Record<string, string>>;
  TEAM_LOGOS?: Readonly<Record<string, string>>;
}

const playerKey = (name: string) => name.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, 'and')
  .replace(/[^a-z0-9]/gi, '')
  .toLowerCase();

@Injectable()
export class MlbTop100Data {
  private readonly document = inject(DOCUMENT);
  private readonly snapshots = this.document.defaultView as (Window & ProspectSnapshots) | null;
  private readonly owners = new Map(Object.entries(this.snapshots?.FANTASY_OWNERS ?? {})
    .map(([player, owner]) => [playerKey(player), owner]));

  readonly prospects = this.snapshots?.TOP_100_PLAYERS ?? [];
  readonly ownershipAvailable = this.owners.size > 0;

  getOwner(player: Prospect) {
    return this.owners.get(playerKey(player.player)) || 'Available';
  }

  getLogo(owner: string) {
    const logo = this.snapshots?.TEAM_LOGOS?.[owner];
    if (!logo) return '';
    const base = logo.startsWith('../') ? this.document.URL : new URL('../', this.document.URL);
    return new URL(logo, base).href;
  }
}
