import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

export interface AllStarTeam {
  readonly owner: string;
  readonly players: readonly {
    name: string;
    league: string;
    team: string;
    position: string;
    starter?: boolean;
  }[];
}

const teamKey = (name: string) => name.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

@Component({
  selector: 'section[uti-all-star-archive]',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './all-star-archive.html',
})
export class AllStarArchive {
  readonly teams = input.required<readonly AllStarTeam[]>();
  readonly logos = input.required<Readonly<Record<string, string>>>();
  private readonly failed = signal<ReadonlySet<string>>(new Set());
  protected readonly total = computed(() => this.teams().reduce((sum, team) => sum + team.players.length, 0));
  protected readonly groups = computed(() => {
    const logos = new Map(Object.entries(this.logos()).map(([team, logo]) => [teamKey(team), logo]));
    return this.teams().map(team => {
      const logo = logos.get(teamKey(team.owner));
      return {
        ...team,
        avatar: logo && !this.failed().has(logo) ? logo : undefined,
        initials: team.owner.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || '?',
      };
    });
  });

  protected hideFailedLogo(logo: string) {
    this.failed.update(failed => new Set([...failed, logo]));
  }
}
