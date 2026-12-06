import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MlbTop100Data } from './mlb-top-100-data';
import { MlbTop100Row, type ProspectRow } from './mlb-top-100-row';

type ProspectFilter = 'team' | 'position' | 'level';

@Component({
  selector: 'uti-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MlbTop100Row],
  providers: [MlbTop100Data],
  templateUrl: './mlb-top-100-page.html',
})
export class MlbTop100Page {
  private readonly data = inject(MlbTop100Data);
  private readonly ownership = signal<ReadonlyMap<number, boolean>>(new Map());
  protected readonly hasRankings = this.data.prospects.length > 0;
  protected readonly ownershipAvailable = this.data.ownershipAvailable;
  protected readonly search = signal('');
  protected readonly availability = signal('');
  protected readonly filters = signal({ team: '', position: '', level: '' });
  protected readonly teams = this.options('team');
  protected readonly positions = this.options('position');
  protected readonly levels = this.options('level');

  private readonly rankedPlayers = this.data.prospects.map(prospect => {
    const owner = this.data.getOwner(prospect);
    return {
      prospect,
      owner,
      hasOwner: owner.trim().toLowerCase() !== 'available',
      logo: this.data.getLogo(owner),
      initials: prospect.player.split(/\s+/).filter(Boolean).slice(0, 2)
        .map(part => part[0]).join('').toUpperCase(),
    };
  });

  protected readonly rows = computed<ProspectRow[]>(() => {
    const query = this.search().trim().toLowerCase();
    const { team, position, level } = this.filters();
    const availability = this.availability();
    const ownership = this.ownership();
    const rows = this.rankedPlayers.map(entry => ({
      ...entry,
      owned: ownership.get(entry.prospect.rank) ?? entry.hasOwner,
    }));
    return rows.filter(({ prospect, owner, owned }) => {
      if ((team && prospect.team !== team) || (position && prospect.position !== position)
        || (level && prospect.level !== level)) return false;
      if ((availability === 'available' && owned) || (availability === 'owned' && !owned)) return false;
      const status = owned ? 'owned taken rostered' : 'available free agent';
      return !query || [
        prospect.player, prospect.position, prospect.team, prospect.level, prospect.eta,
        prospect.age, prospect.heightWeight, prospect.bats, prospect.throws, owner, status,
      ]
        .join(' ').toLowerCase().includes(query);
    });
  });

  protected readonly availableCount = computed(() => this.rows().filter(row => !row.owned).length);

  protected setFilter(key: ProspectFilter, value: string) {
    this.filters.update(filters => ({ ...filters, [key]: value }));
  }

  protected setOwned(rank: number, owned: boolean) {
    this.ownership.update(current => new Map(current).set(rank, owned));
  }

  private options(key: ProspectFilter) {
    return [...new Set(this.data.prospects.map(player => player[key]).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  }
}
