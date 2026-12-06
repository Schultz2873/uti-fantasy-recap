import { titleOdds } from "../../domain/league/title-odds";
import type { buildLeagueHistory } from "../../domain/league/league-history";
import { leagueAnalytics, type WeeklyRow } from "../../domain/league/league-analytics";

export type LeagueHistory = ReturnType<typeof buildLeagueHistory>;

export interface TeamSnapshots {
  FANTASY_OWNERS?: Record<string, string>;
  UTI_PLAYER_VALUES?: [string, number][];
  UTI_DRAFT_ORDER?: { season?: number; picks?: string[] };
  UTI_YAHOO_2023_FINAL_REGULAR_SEASON_RECORDS?: Record<string, unknown>;
}

const HITTING = ["R", "HR", "RBI", "BB", "SO", "NSB", "AVG", "TB"];
const PITCHING = ["W", "L", "QS", "K", "ERA", "WHIP", "NS", "BAA"];

const formatRecord = (record: { wins: number; losses: number; ties: number } | undefined) => record ? `${record.wins}-${record.losses}-${record.ties}` : "—";
const ordinal = (n: number) => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");
/* ---------- Header and quick numbers ---------- */

function seasonsPlayed(H: LeagueHistory, team: string) {
  return [...new Set<number>(H.trackedHistoryRows().filter((row: WeeklyRow) => row.team === team).map((row: WeeklyRow) => Number(row.season)))]
    .filter(Number.isFinite).sort((a, b) => a - b);
}

export function teamHonors(H: LeagueHistory, team: string, snapshots: TeamSnapshots) {
  const seasons = seasonsPlayed(H, team);
  const results = H.knownSeasonResults();
  const record = H.franchiseRecord(team);
  const championships = results.filter(r => r.champion === team).map(r => Number(r.season)).sort((a, b) => b - a);
  const playoffs = seasons.filter(year => H.franchiseRecord(team, null, year, 'playoffs').games > 0);
  const awards = results.map(r => ({
    year: r.season, honors: [
      r.champion === team ? ['gold', '🏆', 'League champion'] : null,
      r.runnerUp === team ? ['silver', '🥈', 'Runner-up'] : null,
      r.thirdPlace === team ? ['bronze', '🥉', 'Third place'] : null,
      r.regularSeasonFirst === team ? ['teal', '👑', 'Best regular-season record'] : null
    ].filter(honor => honor !== null)
  })).filter(r => r.honors.length).sort((a, b) => Number(b.year) - Number(a.year));
  return { record: formatRecord(record), championships, playoffs, awards, firstSeason: seasons[0], outlook: nextSeasonChips(H, team, snapshots) };
}

// Next season's title odds and draft pick: the only numbers not shown elsewhere on the page.
function nextSeasonChips(H: LeagueHistory, team: string, snapshots: TeamSnapshots) {
  const current = H.current;
  const next = (current.season || 2026) + 1;
  const odds = titleOdds(snapshots.FANTASY_OWNERS ?? {}, current.powerRankings || [], snapshots.UTI_PLAYER_VALUES ?? []) || [];
  const line = odds.find(row => row.team === team)?.odds;
  const draft = snapshots.UTI_DRAFT_ORDER;
  const pick = draft?.picks?.indexOf(team) ?? -1;
  return [
    line ? { label: next + ' title odds', value: line } : null,
    pick >= 0 ? { label: (draft?.season || next) + ' draft pick', value: '#' + (pick + 1) } : null,
  ].filter(item => item !== null);
}

// Where the team finished a season's regular-season standings, plus any trophy.
export function seasonFinish(H: LeagueHistory, team: string, season: number, snapshots: TeamSnapshots) {
  const seasonTeams = [...new Set(H.trackedHistoryRows().filter((row: WeeklyRow) => Number(row.season) === season).map((row: WeeklyRow) => row.team))];
  if (season === 2023) Object.keys(snapshots.UTI_YAHOO_2023_FINAL_REGULAR_SEASON_RECORDS || {}).forEach(name => seasonTeams.includes(name) || seasonTeams.push(name));
  if (!seasonTeams.includes(team)) return "";
  const order = seasonTeams.map(name => ({ name, record: H.franchiseRecord(name, null, season, "regular") }))
    .sort((a, b) => b.record.winPct - a.record.winPct || b.record.wins - a.record.wins || a.name.localeCompare(b.name));
  const finish = order.findIndex(row => row.name === team) + 1;
  const result = H.knownSeasonResults().find(row => Number(row.season) === season);
  const trophy = result?.champion === team ? " · 🏆 Champion" : result?.runnerUp === team ? " · 🥈 Runner-up" : result?.thirdPlace === team ? " · 🥉 Third" : "";
  return `${ordinal(finish)} in the standings${trophy}`;
}

/* ---------- Seasons, categories, rivals ---------- */

// Share of each category won in the current season's regular-season matchups.
export function teamCategories(H: LeagueHistory, team: string) {
  const { CATEGORY_RULES } = leagueAnalytics;
  const rows = H.current.regularRows || H.current.rows || [];
  const mine = rows.filter((row: WeeklyRow) => row.team === team);
  const share = (category: string) => {
    let points = 0, games = 0;
    mine.forEach(row => {
      const opponent = rows.find(other => other.week === row.week && other.team === row.opponent);
      const a = Number(row[category]), b = Number(opponent?.[category]);
      if (!opponent || !Number.isFinite(a) || !Number.isFinite(b)) return;
      games += 1;
      points += a === b ? 0.5 : (CATEGORY_RULES[category] === "low" ? a < b : a > b) ? 1 : 0;
    });
    return games ? Math.round((points / games) * 100) : null;
  };
  return [
    { label: 'Hitting', categories: HITTING },
    { label: 'Pitching', categories: PITCHING },
  ].map(group => ({
    label: group.label, categories: group.categories.map(category => ({ category, pct: share(category) }))
      .filter(row => row.pct !== null),
  }));
}

export function teamRivals(H: LeagueHistory, team: string) {
  const matchups = H.franchiseTeams().filter(name => name !== team).map(name => ({
    name,
    all: H.franchiseRecord(team, name),
    playoffs: H.franchiseRecord(team, name, null, "playoffs")
  })).filter(row => row.all.games >= 4);

  const byPct = [...matchups].sort((a, b) => b.all.winPct - a.all.winPct || b.all.games - a.all.games);
  const owns = byPct[0];
  const owned = byPct[byPct.length - 1];
  const playoff = [...matchups].filter(row => row.playoffs.wins > 0).sort((a, b) => b.playoffs.wins - a.playoffs.wins)[0];
  const pct = (record: { winPct: number }) => `${Math.round(record.winPct * 100)}%`;

  return [
    owns ? { kind: 'owns', label: 'Owns', team: owns.name, record: formatRecord(owns.all), note: 'all-time · ' + pct(owns.all) } : null,
    owned ? { kind: 'owned', label: 'Owned by', team: owned.name, record: formatRecord(owned.all),
      note: 'all-time' + (owned.playoffs.games ? ` · ${owned.playoffs.wins}-${owned.playoffs.losses} in the playoffs` : '') } : null,
    playoff ? { kind: 'playoff', label: 'Playoff victim', team: playoff.name,
      record: `${playoff.playoffs.wins}-${playoff.playoffs.losses}`, note: 'in the playoffs' } : null,
  ].filter(row => row !== null);
}
