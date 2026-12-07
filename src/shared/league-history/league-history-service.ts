import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { leagueAnalytics, type WeeklyRow } from '../../domain/league/league-analytics';
import { buildLeagueHistory, type LeagueHistorySnapshots } from '../../domain/league/league-history';

const yahooSeasons = [
  { year: 2025, key: 'UTI_YAHOO_2025_WEEKLY_TEAM_STATS', url: 'data/history/2025-yahoo-weekly-team-stats.js' },
  { year: 2024, key: 'UTI_YAHOO_2024_WEEKLY_TEAM_STATS', url: 'data/history/2024-yahoo-weekly-team-stats.js' },
  { year: 2023, key: 'UTI_YAHOO_2023_WEEKLY_TEAM_STATS', url: 'data/history/2023-yahoo-weekly-team-stats.js?v=2023-full' },
] as const;

type YahooSeason = typeof yahooSeasons[number];
type HistoryGlobals = Partial<Record<YahooSeason['key'], WeeklyRow[]>> & {
  TEAM_LOGOS?: LeagueHistorySnapshots['teamLogos'];
  UTI_WEEKLY_TEAM_STATS?: WeeklyRow[];
  UTI_YAHOO_2023_FINAL_REGULAR_SEASON_RECORDS?: LeagueHistorySnapshots['finalRegularRecords2023'];
  UTI_SEASON_RESULTS?: LeagueHistorySnapshots['results'];
};

@Injectable({ providedIn: 'root' })
export class LeagueHistoryService {
  private readonly document = inject(DOCUMENT);
  private pending?: Promise<ReturnType<typeof buildLeagueHistory>>;

  load() {
    return this.pending ??= this.loadSnapshots().catch(error => {
      this.pending = undefined;
      throw error;
    });
  }

  private async loadSnapshots() {
    const browser = this.document.defaultView as (Window & HistoryGlobals) | null;
    if (!browser) throw Error('League history requires a browser.');
    const [current, yahoo] = await Promise.all([
      leagueAnalytics.load('data/weekly-team-stats.csv', browser.UTI_WEEKLY_TEAM_STATS),
      Promise.all(yahooSeasons.map(async season => {
        try {
          if (!browser[season.key]) await this.loadScript(season.url);
        } catch (error) {
          console.warn(`${season.year} Yahoo history could not load.`, error);
        }
        return [season.year, browser[season.key] ?? []] as const;
      })),
    ]);
    return buildLeagueHistory(current, {
      teamLogos: browser.TEAM_LOGOS,
      finalRegularRecords2023: browser.UTI_YAHOO_2023_FINAL_REGULAR_SEASON_RECORDS,
      results: browser.UTI_SEASON_RESULTS,
      yahooRows: Object.fromEntries(yahoo),
    });
  }

  private loadScript(url: string) {
    return new Promise<void>((resolve, reject) => {
      const script = this.document.createElement('script');
      script.src = url;
      script.onload = () => resolve();
      script.onerror = () => reject(Error(`Could not load ${url}`));
      this.document.head.append(script);
    });
  }
}
