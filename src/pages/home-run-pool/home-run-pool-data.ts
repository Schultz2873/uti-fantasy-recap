import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { fetchSeasonStats } from '../../domain/mlb/season-stats';
import { rankPoolTeams, type PoolStandings, type PoolTeam } from './pool-standings';

interface PoolSnapshots {
  HOME_RUN_POOL_SETTINGS?: { season?: number; final?: boolean };
  HOME_RUN_POOL?: readonly PoolTeam[];
  TEAM_LOGOS?: Readonly<Record<string, string>>;
}

type PoolState =
  | { status: 'loading' | 'error' }
  | { status: 'ready'; standings: PoolStandings; updatedAt: Date };

const refreshMs = 30 * 60 * 1000;

@Injectable()
export class HomeRunPoolData {
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private readonly snapshots = this.document.defaultView as (Window & PoolSnapshots) | null;
  private readonly request = new AbortController();
  private readonly state = signal<PoolState>({ status: 'loading' });
  private started = false;
  private fetching = false;

  readonly season = this.snapshots?.HOME_RUN_POOL_SETTINGS?.season ?? new Date().getFullYear();
  readonly final = Boolean(this.snapshots?.HOME_RUN_POOL_SETTINGS?.final);
  readonly result = this.state.asReadonly();

  start() {
    if (this.started) return;
    this.started = true;
    this.destroy.onDestroy(() => this.request.abort());
    void this.load();
    if (!this.final) {
      const timer = setInterval(() => void this.load(), refreshMs);
      this.destroy.onDestroy(() => clearInterval(timer));
    }
  }

  logo(team: string) {
    const logo = this.snapshots?.TEAM_LOGOS?.[team];
    if (!logo) return '';
    const page = new URL(this.document.baseURI);
    if (page.pathname.includes('/tools/') && !logo.startsWith('../')) {
      return new URL(logo, new URL('../', page)).href;
    }
    return new URL(logo, page).href;
  }

  private async load() {
    if (this.fetching || this.request.signal.aborted) return;
    this.fetching = true;
    try {
      const splits = await fetchSeasonStats('hitting', this.season, this.request.signal);
      if (this.request.signal.aborted) return;
      const standings = rankPoolTeams(this.snapshots?.HOME_RUN_POOL ?? [], splits);
      this.state.set({ status: 'ready', standings, updatedAt: new Date() });
    } catch (error) {
      if (this.request.signal.aborted) return;
      console.error(error);
      this.state.set({ status: 'error' });
    } finally {
      this.fetching = false;
    }
  }
}
