import { leagueAnalytics, type WeeklyRow } from '../../domain/league/league-analytics';

type Matchup = ReturnType<typeof leagueAnalytics.uniqueMatchups>[number];
type Streak = ReturnType<typeof leagueAnalytics.teamStreaks>[string]['current'];
type SeasonStreak = Pick<Streak, 'length' | 'startWeek' | 'endWeek'> & { season?: string };

export interface RecordSnapshots {
  UTI_YAHOO_2023_WEEKLY_TEAM_STATS?: WeeklyRow[];
  UTI_YAHOO_2024_WEEKLY_TEAM_STATS?: WeeklyRow[];
  UTI_YAHOO_2025_WEEKLY_TEAM_STATS?: WeeklyRow[];
  UTI_WEEKLY_TEAM_STATS?: WeeklyRow[];
  TEAM_LOGOS?: Record<string, string>;
}

// 2026 recap pages start at Week 3.
export const FIRST_RECAP_WEEK = 3;
// Week 1 and the All-Star break week run about two weeks long, so their counting stats would
// swamp the single-week records. A week counts as long when the league's average total bases
// is this much above the season's typical (median) week.
const LONG_WEEK_FACTOR = 1.3;
export const CURRENT_SEASON = 2026;

const CATEGORY_RECORDS: { key: string; label: string; minimum?: [string, number]; lowerIsBetter?: boolean; format?: (value: number) => string }[] = [
  { key: "R", label: "Runs" },
  { key: "HR", label: "Home runs" },
  { key: "RBI", label: "RBI" },
  { key: "BB", label: "Walks" },
  { key: "NSB", label: "Net steals" },
  { key: "TB", label: "Total bases" },
  { key: "AVG", label: "Batting average", minimum: ["AB", 150], format: value => value.toFixed(3).replace(/^0/, "") },
  { key: "K", label: "Strikeouts" },
  { key: "W", label: "Wins" },
  { key: "QS", label: "Quality starts" },
  { key: "NS", label: "Net saves" },
  { key: "SVH", label: "Saves + holds" },
  { key: "ERA", label: "ERA", lowerIsBetter: true, minimum: ["IP", 30], format: value => value.toFixed(2) },
  { key: "WHIP", label: "WHIP", lowerIsBetter: true, minimum: ["IP", 30], format: value => value.toFixed(3) },
  { key: "BAA", label: "Opponent average", lowerIsBetter: true, minimum: ["IP", 30], format: value => value.toFixed(3).replace(/^0/, "") }
];

// Yahoo seasons (2023-2025): same hitting categories, different pitching ones.
const YAHOO_CATEGORY_RULES = {
  R: "high", HR: "high", RBI: "high", BB: "high", SO: "low", NSB: "high", AVG: "high", TB: "high",
  W: "high", L: "low", K: "high", ERA: "low", WHIP: "low", QS: "high", BSV: "low", SVH: "high"
};

// Former franchises that only appear in older seasons.
export const LEGACY_TEAM_LOGOS: Record<string, string> = {
  "Pat James's Swell Team": "images/owners/pat-james-swell-team.png",
  "You Don't Kno Bo (2023)": "images/owners/you-dont-kno-bo-2023.png"
};

const HISTORY_GLOBALS = [
  ["UTI_YAHOO_2023_WEEKLY_TEAM_STATS", 2023],
  ["UTI_YAHOO_2024_WEEKLY_TEAM_STATS", 2024],
  ["UTI_YAHOO_2025_WEEKLY_TEAM_STATS", 2025]
] as const;

export const score = (matchup: Matchup) => `${matchup.winner.score}–${matchup.loser.score}`;
export const seasonOf = (row: WeeklyRow) => Number(row.season);
const isYahooRow = (row: WeeklyRow) => "SVH" in row;

/* ---------- Calculations ---------- */

// "season|week" keys for the double-length weeks (see LONG_WEEK_FACTOR).
function longWeeks(rows: WeeklyRow[]) {
  const totals: Record<string, { season: number; sum: number; count: number }> = {};
  rows.forEach(row => {
    const key = `${seasonOf(row)}|${row.week}`;
    const entry = totals[key] = totals[key] || { season: seasonOf(row), sum: 0, count: 0 };
    entry.sum += Number(row.TB) || 0;
    entry.count += 1;
  });

  const bySeason: Record<number, [string, number][]> = {};
  Object.entries(totals).forEach(([key, { season, sum, count }]) => (bySeason[season] = bySeason[season] || []).push([key, sum / count]));

  const long = new Set();
  Object.values(bySeason).forEach(weeks => {
    const sorted = weeks.map(([, average]) => average).sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    weeks.filter(([, average]) => average > median * LONG_WEEK_FACTOR).forEach(([key]) => long.add(key));
  });
  return long;
}

// Best single-week value for each category, with how many other team-weeks tied it.
export function categoryRecords(rows: WeeklyRow[]) {
  const long = longWeeks(rows);
  const eligible = rows.filter(row => !long.has(`${seasonOf(row)}|${row.week}`));

  // Blank cells are missing data, not zero (Number("") is 0).
  const hasValue = (value: unknown) => value !== "" && value != null && Number.isFinite(Number(value));

  return CATEGORY_RECORDS.map(category => {
    const candidates = eligible.filter(row => {
      if (!hasValue(row[category.key])) return false;
      if (!category.minimum) return true;
      // AB and IP aren't in the Fantrax import; a week without them still qualifies
      // (every imported week so far has had well over the minimum).
      const [field, min] = category.minimum;
      return !hasValue(row[field]) || Number(row[field]) >= min;
    });

    const sorted = [...candidates].sort((a, b) => category.lowerIsBetter
      ? Number(a[category.key]) - Number(b[category.key])
      : Number(b[category.key]) - Number(a[category.key]));
    const best = sorted[0];
    if (!best) return null;

    const value = Number(best[category.key]);
    const tiedWith = sorted.filter(row => Number(row[category.key]) === value).length - 1;
    return { ...category, row: best, value, tiedWith };
  }).filter(record => record !== null);
}

// 1 if a wins the category, -1 if b wins, 0 for a tie or a missing value.
function compareValue(a: unknown, b: unknown, rule: string) {
  const av = Number(a);
  const bv = Number(b);
  if (!Number.isFinite(av) || !Number.isFinite(bv) || av === bv) return 0;
  return (rule === "low" ? av < bv : av > bv) ? 1 : -1;
}

// Categories won by `row` against `other`, scored on that season's categories (ties count half).
function categoryPoints(row: WeeklyRow, other: WeeklyRow) {
  const rules = isYahooRow(row) ? YAHOO_CATEGORY_RULES : leagueAnalytics.CATEGORY_RULES;
  return Object.entries(rules).reduce((sum, [category, rule]) => {
    const result = compareValue(row[category], other[category], rule);
    return sum + (result > 0 ? 1 : result === 0 ? 0.5 : 0);
  }, 0);
}

// Each team's all-play rank for every regular-season week (1 = beat the most teams).
function weeklyAllPlayRanks(rows: WeeklyRow[]) {
  const { phaseFor } = leagueAnalytics;
  const byWeek: Record<string, WeeklyRow[]> = {};
  rows.filter(row => phaseFor(row) === "regular").forEach(row => {
    const key = `${seasonOf(row)}|${row.week}`;
    (byWeek[key] = byWeek[key] || []).push(row);
  });

  const ranks: Record<string, { rank: number; of: number }> = {};
  Object.entries(byWeek).forEach(([key, weekRows]) => {
    const points = weekRows.map(row => ({
      team: row.team,
      points: weekRows.reduce((sum, other) => {
        if (other === row) return sum;
        const mine = categoryPoints(row, other);
        const theirs = categoryPoints(other, row);
        return sum + (mine > theirs ? 1 : mine === theirs ? 0.5 : 0);
      }, 0)
    })).sort((a, b) => b.points - a.points);

    points.forEach((entry, index) => {
      ranks[`${key}|${entry.team}`] = { rank: index + 1, of: points.length };
    });
  });
  return ranks;
}

// Robbed: a top-3 week against the whole league, but lost. Stolen: bottom-3 week, but won.
export function robbedAndStolen(rows: WeeklyRow[]) {
  const { matchupResult, phaseFor } = leagueAnalytics;
  const ranks = weeklyAllPlayRanks(rows);
  const robbed: { row: WeeklyRow; rank: number; of: number }[] = [];
  const stolen: typeof robbed = [];

  rows.filter(row => phaseFor(row) === "regular").forEach(row => {
    const rank = ranks[`${seasonOf(row)}|${row.week}|${row.team}`];
    if (!rank) return;
    const result = matchupResult(row);
    const entry = { row, ...rank };
    if (result === "L" && rank.rank <= 3) robbed.push(entry);
    if (result === "W" && rank.rank > rank.of - 3) stolen.push(entry);
  });

  // Most robbed (best rank, then the narrowest loss) and most stolen first.
  const margin = ({ row }: { row: WeeklyRow }) => Math.abs(Number(row.official_score_for) - Number(row.official_score_against));
  robbed.sort((a, b) => a.rank - b.rank || margin(a) - margin(b) || seasonOf(b.row) - seasonOf(a.row) || Number(a.row.week) - Number(b.row.week));
  stolen.sort((a, b) => b.rank - a.rank || margin(a) - margin(b) || seasonOf(b.row) - seasonOf(a.row) || Number(a.row.week) - Number(b.row.week));
  return { robbed, stolen };
}

// Streaks run within a season. For each team: its best win streak and worst losing streak
// (with the season they came in) and its streak in the latest season shown.
export function seasonStreaks(rows: WeeklyRow[]) {
  const bySeason: Record<number, WeeklyRow[]> = {};
  rows.forEach(row => (bySeason[seasonOf(row)] = bySeason[seasonOf(row)] || []).push(row));
  const latestSeason = Math.max(...Object.keys(bySeason).map(Number));

  const teams: Record<string, { longestWin: SeasonStreak; longestLoss: SeasonStreak; current: Streak | null }> = {};
  Object.entries(bySeason).forEach(([season, seasonRows]) => {
    Object.entries(leagueAnalytics.teamStreaks(seasonRows)).forEach(([name, streak]) => {
      const entry = teams[name] = teams[name] || { longestWin: { length: 0 }, longestLoss: { length: 0 }, current: null };
      if (streak.longestWin.length > entry.longestWin.length) entry.longestWin = { ...streak.longestWin, season };
      if (streak.longestLoss.length > entry.longestLoss.length) entry.longestLoss = { ...streak.longestLoss, season };
      if (Number(season) === latestSeason) entry.current = streak.current;
    });
  });
  return teams;
}

// Head-to-head records for every pair of franchises across all tracked seasons.
export function rivalries(allRows: WeeklyRow[]) {
  const pairs: Record<string, { a: string; b: string; wins: Record<string, number>; ties: number; seasons: Set<number> }> = {};

  leagueAnalytics.uniqueMatchups(allRows).forEach(matchup => {
    const [a, b] = [matchup.winner.team, matchup.loser.team].sort();
    const key = `${a}|${b}`;
    const pair = pairs[key] = pairs[key] || { a, b, wins: { [a]: 0, [b]: 0 }, ties: 0, seasons: new Set() };
    pair.seasons.add(Number(matchup.season));
    if (matchup.tie) pair.ties += 1;
    else pair.wins[matchup.winner.team] += 1;
  });

  return Object.values(pairs).map(pair => {
    const [leader, trailer] = pair.wins[pair.a] >= pair.wins[pair.b] ? [pair.a, pair.b] : [pair.b, pair.a];
    const games = pair.wins[pair.a] + pair.wins[pair.b] + pair.ties;
    return {
      leader,
      trailer,
      leaderWins: pair.wins[leader],
      trailerWins: pair.wins[trailer],
      ties: pair.ties,
      games,
      leaderPct: (pair.wins[leader] + pair.ties / 2) / games,
      seasons: [...pair.seasons].sort((a, b) => a - b)
    };
  });
}

export function allTrackedRows(snapshots: RecordSnapshots) {
  const history = HISTORY_GLOBALS.flatMap(([name, season]) =>
    (snapshots[name] || []).map(row => ({ ...row, season: Number(row.season || season) }))
  );
  const current = (snapshots.UTI_WEEKLY_TEAM_STATS || []).map(row => ({ ...row, season: Number(row.season || CURRENT_SEASON) }));
  return [...history, ...current];
}
