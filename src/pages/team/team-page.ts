import { DOCUMENT } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LeagueHistoryService } from '../../shared/league-history/league-history-service';
import { TeamCornerstones } from './team-cornerstones';
import { TeamLineup } from './team-lineup';
import type { LineupSnapshots } from './team-lineup-data';
import { type LeagueHistory, seasonFinish, teamCategories, teamHonors, teamRivals, type TeamSnapshots } from './team-history';

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [TeamCornerstones, TeamLineup],
  templateUrl: './team-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamPage {
  private readonly document = inject(DOCUMENT);
  private readonly historyService = inject(LeagueHistoryService);
  private readonly snapshots = this.document.defaultView as (Window & TeamSnapshots & LineupSnapshots) | null;
  private readonly history = signal<LeagueHistory | null>(null);
  protected readonly team = signal('');
  protected readonly teams = Object.keys(this.snapshots?.UTI_ROSTERS?.teams ?? {}).sort((a, b) => a.localeCompare(b));
  protected readonly error = signal('');
  protected readonly season = signal('2026');
  protected readonly encodedName = encodeURIComponent;
  protected readonly profile = computed(() => this.history()?.profileBody(this.team(), this.season()));
  protected readonly honors = computed(() => {
    const history = this.history();
    return history && this.team() ? teamHonors(history, this.team(), this.snapshots ?? {}) : null;
  });
  protected readonly categories = computed(() => {
    const history = this.history();
    return history && this.team() ? teamCategories(history, this.team()) : [];
  });
  protected readonly rivals = computed(() => {
    const history = this.history();
    return history && this.team() ? teamRivals(history, this.team()) : [];
  });
  protected readonly currentYear = computed(() => this.history()?.current.season ?? 2026);
  protected readonly verdict = computed(() => {
    const profile = this.profile();
    const history = this.history();
    if (!profile || !history) return '';
    const finish = seasonFinish(history, this.team(), profile.year, this.snapshots ?? {});
    return `${profile.verdict} · ${finish || `${profile.year} ${profile.source === 'yahoo' ? 'Yahoo' : 'Fantrax'}`}`;
  });

  constructor() {
    afterNextRender(() => void this.load());
  }

  protected logo(team: string) {
    return this.history()?.logoFor(team);
  }

  protected chooseTeam(team: string, dialog: HTMLDialogElement) {
    if (dialog.open) dialog.close();
    this.setTeam(team);
    const url = new URL(this.document.URL);
    url.searchParams.set('team', team);
    this.document.defaultView?.history.replaceState(null, '', url);
  }

  protected openHonors(button: HTMLElement, dialog: HTMLDialogElement) {
    const rect = button.getBoundingClientRect();
    const browser = this.document.defaultView;
    if (!browser) return;
    dialog.style.left = `${Math.max(12, Math.min(rect.left, browser.innerWidth - 432))}px`;
    dialog.style.top = `${Math.max(12, Math.min(rect.bottom + 10, browser.innerHeight - 330))}px`;
    dialog.showModal();
  }

  protected closeHonors(event: MouseEvent, dialog: HTMLDialogElement) {
    const bounds = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
  }

  private setTeam(team: string) {
    this.team.set(team);
    this.season.set(String(this.currentYear()));
    if (team) this.document.title = `${team} | Union of Ten Idiots`;
  }

  private async load() {
    try {
      const history = await this.historyService.load();
      this.history.set(history);
      const requested = new URL(this.document.URL).searchParams.get('team')?.toLowerCase();
      const leader = history.current.powerRankings[0]?.team;
      this.setTeam(this.teams.find(name => name.toLowerCase() === requested) ||
        (leader && this.teams.includes(leader) ? leader : this.teams[0]) || '');
    } catch (error) {
      console.error('Team history could not load.', error);
      this.error.set('Team history is unavailable. Refresh to try again.');
    }
  }
}
