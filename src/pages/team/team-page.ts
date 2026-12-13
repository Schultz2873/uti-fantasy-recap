import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TeamProfileDirectory } from '../../shared/team-profile-directory';
import { DOCUMENT } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { LeagueHistoryService } from '../../shared/league-history/league-history-service';
import { TeamCornerstones } from './team-cornerstones';
import { TeamLineup } from './team-lineup';
import type { LineupSnapshots } from './team-lineup-data';
import { TeamRosterSource, type TeamRosterState } from './team-roster-source';
import { type LeagueHistory, seasonFinish, teamCategories, teamHonors, teamRivals, type TeamSnapshots } from './team-history';

@Component({
  selector: 'uti-page',
  standalone: true,
  imports: [TeamCornerstones, TeamLineup],
  templateUrl: './team-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TeamPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly profiles = inject(TeamProfileDirectory);
  private readonly document = inject(DOCUMENT);
  private readonly historyService = inject(LeagueHistoryService);
  private readonly rosterSource = inject(TeamRosterSource);
  private readonly snapshots = this.document.defaultView as (Window & TeamSnapshots & LineupSnapshots) | null;
  private readonly history = signal<LeagueHistory | null>(null);
  protected readonly team = signal('');
  protected readonly rosterState = signal<TeamRosterState | null>(null);
  protected readonly rosterSnapshots = computed(() => {
    const state = this.rosterState();
    return state && 'snapshots' in state ? state.snapshots : null;
  });
  protected readonly teams = computed(() =>
    Object.keys((this.rosterSnapshots() ?? this.snapshots)?.UTI_ROSTERS?.teams ?? {})
      .sort((a, b) => a.localeCompare(b)),
  );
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
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.rosterState()) this.selectInitialTeam();
    });
    afterNextRender(() => void this.load());
  }

  protected logo(team: string) {
    return this.history()?.logoFor(team);
  }

  protected chooseTeam(team: string, dialog: HTMLDialogElement) {
    if (dialog.open) dialog.close();
    void this.router.navigate([], {
      relativeTo: this.route, queryParams: this.profiles.profileQuery(team), replaceUrl: true,
    });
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
    await Promise.all([this.loadHistory(), this.loadRosters()]);
    if (this.route.snapshot.queryParamMap.has('teamId')) await this.profiles.load();
    this.selectInitialTeam();
  }

  protected async retryRosters() {
    await this.loadRosters();
    if (!this.teams().includes(this.team())) this.selectInitialTeam();
  }

  private async loadRosters() {
    this.rosterState.set(null);
    this.rosterState.set(await this.rosterSource.load());
  }

  private selectInitialTeam() {
    const params = this.route.snapshot.queryParamMap;
    const id = params.get('teamId');
    const requested = params.get('team')?.toLowerCase();
    const leader = this.history()?.current.powerRankings[0]?.team;
    const teams = this.teams();
    this.setTeam(teams.find(name => id ? this.profiles.profileQuery(name).teamId === id : name.toLowerCase() === requested) ||
      (leader && teams.includes(leader) ? leader : teams[0]) || '');
  }

  private async loadHistory() {
    try {
      this.history.set(await this.historyService.load());
    } catch (error) {
      console.error('Team history could not load.', error);
      this.error.set('Team history is unavailable. Refresh to try again.');
    }
  }
}
