import { leagueAnalytics, type WeeklyRow } from "./league-analytics";

type Summary = ReturnType<typeof leagueAnalytics.buildSummary>;
export interface SeasonChartData {
  allPlay: (Summary["allPlayRecords"][string] & { team: string })[];
  power: Summary["powerRankings"];
  luck: Pick<Summary["luckIndex"][number], "team" | "luck" | "actualPoints" | "expectedPoints">[];
  categories: { name: string; team: string; percentage: number }[];
  logos: Record<string, string>;
}

type GameRecord = { wins: number; losses: number; ties: number; points: number; games: number; winPct: number };
type TeamRecords = Record<string, GameRecord>;
type RankedRecord = GameRecord & { team: string };
type Outcome = "win" | "loss" | "tie";
type Rules = Record<string, string>;
type WeeklyRank = RankedRecord & { week: number; rank: number };
interface Scoring {
  categories: string[];
  rules: Rules;
  hittingCategories: string[];
  pitchingCategories: string[];
  season: number;
  source: string;
}
interface SeasonData extends Omit<Scoring, "rules"> {
  rows: WeeklyRow[];
  allRows?: WeeklyRow[];
  regularRows?: WeeklyRow[];
  playoffRows?: WeeklyRow[];
  weeks: number[];
  categoryRules: Rules;
  officialRecords: TeamRecords;
  allPlayRecords: TeamRecords;
  categoryRecords: Record<string, TeamRecords>;
  categoryKings: Record<string, { team: string; winPct: number }[]>;
  luckIndex: SeasonChartData["luck"];
  powerRankings: SeasonChartData["power"];
}
interface SeasonResult {
  season: number | string;
  champion?: string;
  runnerUp?: string;
  thirdPlace?: string;
  regularSeasonFirst?: string | null;
  finalStandings?: [number, string][];
}
type Finish = "champion" | "runnerUp" | "thirdPlace" | "regularSeasonFirst";

export interface LeagueHistorySnapshots {
  teamLogos?: Record<string, string>;
  finalRegularRecords2023?: Record<string, GameRecord>;
  results?: SeasonResult[];
  yahooRows: Partial<Record<number, WeeklyRow[]>>;
}

const YAHOO_SEASONS = [2025, 2024, 2023] as const;

export function buildLeagueHistory(data: Summary, snapshots: LeagueHistorySnapshots) {
  const CURRENT_SEASON = 2026;
  const FALLBACK_LOGO = "images/owners/gunnarrhea.png";
  const LEGACY_TEAM_LOGOS: Record<string, string> = {
    "Pat James's Swell Team": "images/owners/pat-james-swell-team.png",
    "You Don't Kno Bo (2023)": "images/owners/you-dont-kno-bo-2023.png"
  };

  // 2026 Fantrax categories.
  const HITTING_CATEGORIES = ["R", "HR", "RBI", "BB", "SO", "NSB", "AVG", "TB"];
  const PITCHING_CATEGORIES = ["W", "L", "QS", "NS", "K", "ERA", "WHIP", "BAA"];

  // 2023-2025 Yahoo seasons all used the same categories.
  const YAHOO_HITTING_CATEGORIES = ["R", "HR", "RBI", "BB", "SO", "TB", "AVG", "NSB"];
  const YAHOO_PITCHING_CATEGORIES = ["W", "L", "K", "ERA", "WHIP", "QS", "BSV", "SVH"];
  const YAHOO_RULES = {
    R: "high",
    HR: "high",
    RBI: "high",
    BB: "high",
    SO: "low",
    TB: "high",
    AVG: "high",
    NSB: "high",
    W: "high",
    L: "low",
    K: "high",
    ERA: "low",
    WHIP: "low",
    QS: "high",
    BSV: "low",
    SVH: "high"
  };

  const PLACEMENT_META = {
    champion: { icon: "🥇", label: "Championships", header: "Gold" },
    runnerUp: { icon: "🥈", label: "Runner-up finishes", header: "Silver" },
    thirdPlace: { icon: "🥉", label: "Third-place finishes", header: "Bronze" },
    regularSeasonFirst: { icon: "👑", label: "Regular-season No. 1 finishes", header: "Reg. #1" }
  };

  /* ---------- State ---------- */

  let latestAnalytics: SeasonData | null = null; // current (2026) season summary
  const yahooHistory: Record<number, { analytics: SeasonData; allRows: WeeklyRow[] }> = {};     // season -> { analytics, allRows }

  /* ---------- 2. Formatting helpers ---------- */

  function formatPct(value: unknown) {
    return `${(Number(value || 0) * 100).toFixed(1)}%`;
  }

  function formatSigned(value: unknown) {
    const n = Number(value || 0);
    return `${n >= 0 ? "+" : ""}${n.toFixed(2)}`;
  }

  function formatRecord(record: GameRecord | undefined) {
    if (!record) return "—";
    return `${record.wins}-${record.losses}-${record.ties}`;
  }

  function weekSpan(weeks: number[]) {
    return `${weeks[0]}–${weeks[weeks.length - 1]}`;
  }

  function logoFor(team: string) {
    return LEGACY_TEAM_LOGOS[team] || snapshots.teamLogos?.[team] || FALLBACK_LOGO;
  }

  function historyPhase(row: WeeklyRow) {
    return String(row?.phase || row?.season_type || "regular").toLowerCase() === "playoffs"
      ? "playoffs"
      : "regular";
  }

  function isPlayoffRow(row: WeeklyRow) {
    return historyPhase(row) === "playoffs";
  }

  function chartData(data: SeasonData): SeasonChartData {
    const allPlay = sortedAllPlayFor(data);
    const power = data.powerRankings;
    const luck = data.luckIndex;
    const categories = data.categories.map(name => ({
      name,
      team: data.categoryKings[name][0]?.team || '—',
      percentage: Number(data.categoryKings[name][0]?.winPct || 0),
    }));
    const teams = new Set([...allPlay, ...power, ...luck, ...categories].map(row => row.team));
    const logos = Object.fromEntries([...teams].map(team => [team, logoFor(team)]));
    return { allPlay, power, luck, categories, logos };
  }

  /* ---------- 4. Record math ---------- */

  function emptyRecord() {
    return { wins: 0, losses: 0, ties: 0, points: 0, games: 0, winPct: 0 };
  }

  function ensureRecord(records: TeamRecords, team: string) {
    if (!records[team]) records[team] = emptyRecord();
    return records[team];
  }

  function setWinPct(record: GameRecord) {
    record.winPct = record.games ? record.points / record.games : 0;
  }

  // Adds one game to `record`. outcome is "win", "loss", or "tie".
  function addOutcome(record: GameRecord, outcome: Outcome) {
    record.games += 1;
    if (outcome === "win") {
      record.wins += 1;
      record.points += 1;
    } else if (outcome === "loss") {
      record.losses += 1;
    } else {
      record.ties += 1;
      record.points += 0.5;
    }
  }

  // Adds one head-to-head game to both records. result > 0 means A won, < 0 means B won.
  function addHeadToHead(recordA: GameRecord, recordB: GameRecord, result: number) {
    addOutcome(recordA, result > 0 ? "win" : result < 0 ? "loss" : "tie");
    addOutcome(recordB, result < 0 ? "win" : result > 0 ? "loss" : "tie");
  }

  // Official matchup outcome for a team-week row, honoring playoff tiebreak winners.
  function matchupOutcome(row: WeeklyRow): Outcome | null {
    const scoreFor = Number(row?.official_score_for);
    const scoreAgainst = Number(row?.official_score_against);
    if (!Number.isFinite(scoreFor) || !Number.isFinite(scoreAgainst)) return null;

    if (scoreFor > scoreAgainst) return "win";
    if (scoreFor < scoreAgainst) return "loss";

    const tiebreakWinner = String(row?.tiebreak_winner || row?.playoff_tiebreak_winner || "").trim();
    if (!tiebreakWinner) return "tie";

    const teamName = String(row?.team || "").trim();
    const opponentName = String(row?.opponent || "").trim();
    if (tiebreakWinner === teamName) return "win";
    if (tiebreakWinner === opponentName) return "loss";
    return "tie";
  }

  function recordFromRows(rows: WeeklyRow[]) {
    const record = emptyRecord();

    rows.forEach(row => {
      const outcome = matchupOutcome(row);
      if (outcome) addOutcome(record, outcome);
    });

    setWinPct(record);
    return record;
  }

  function combineRecords(...records: GameRecord[]) {
    const combined = emptyRecord();

    records.filter(Boolean).forEach(record => {
      combined.wins += Number(record.wins || 0);
      combined.losses += Number(record.losses || 0);
      combined.ties += Number(record.ties || 0);
      combined.games += Number(record.games || 0);
      combined.points += Number(record.points ?? (Number(record.wins || 0) + Number(record.ties || 0) * 0.5));
    });

    setWinPct(combined);
    return combined;
  }

  function groupRowsByWeek(rows: WeeklyRow[]) {
    return rows.reduce((map, row) => {
      const week = Number(row.week);
      const existing = map.get(week);
      if (existing) existing.push(row);
      else map.set(week, [row]);
      return map;
    }, new Map<number, WeeklyRow[]>());
  }

  // Calls fn(a, b) once for every pair of rows in the list.
  function forEachPair(rows: WeeklyRow[], fn: (a: WeeklyRow, b: WeeklyRow) => void) {
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        fn(rows[i], rows[j]);
      }
    }
  }

  function compareCategoryValue(a: WeeklyRow, b: WeeklyRow, category: string, rules: Rules) {
    const av = Number(a?.[category]);
    const bv = Number(b?.[category]);
    if (!Number.isFinite(av) || !Number.isFinite(bv) || av === bv) return 0;

    const lowerWins = rules?.[category] === "low";
    if (lowerWins) return av < bv ? 1 : -1;
    return av > bv ? 1 : -1;
  }

  // Category-by-category score for one matchup (ties count half).
  function compareTeamsOn(a: WeeklyRow, b: WeeklyRow, categories: string[], rules: Rules) {
    let scoreA = 0;
    let scoreB = 0;

    categories.forEach(category => {
      const result = compareCategoryValue(a, b, category, rules);
      if (result > 0) scoreA += 1;
      else if (result < 0) scoreB += 1;
      else {
        scoreA += 0.5;
        scoreB += 0.5;
      }
    });

    return { scoreA, scoreB };
  }

  function byWinPct(a: RankedRecord, b: RankedRecord) {
    return b.winPct - a.winPct || b.points - a.points || a.team.localeCompare(b.team);
  }

  // Builds the same summary shape as UTIAnalytics.buildSummary for a Yahoo season.
  function buildGenericSeasonAnalytics(rows: WeeklyRow[], { categories, rules, hittingCategories, pitchingCategories, season, source }: Scoring): SeasonData {
    const byWeek = groupRowsByWeek(rows);
    const officialRecords: TeamRecords = {};
    const allPlayRecords: TeamRecords = {};
    const categoryRecords: Record<string, TeamRecords> = {};

    const ensureCategories = (team: string) => {
      if (!categoryRecords[team]) {
        categoryRecords[team] = {};
        categories.forEach(category => {
          categoryRecords[team][category] = emptyRecord();
        });
      }
      return categoryRecords[team];
    };

    rows.forEach(row => {
      const record = ensureRecord(officialRecords, row.team);
      const outcome = matchupOutcome(row);
      if (outcome) addOutcome(record, outcome);
    });

    for (const weekRows of byWeek.values()) {
      forEachPair(weekRows, (a, b) => {
        const { scoreA, scoreB } = compareTeamsOn(a, b, categories, rules);
        addHeadToHead(ensureRecord(allPlayRecords, a.team), ensureRecord(allPlayRecords, b.team), scoreA - scoreB);

        categories.forEach(category => {
          addHeadToHead(
            ensureCategories(a.team)[category],
            ensureCategories(b.team)[category],
            compareCategoryValue(a, b, category, rules)
          );
        });
      });
    }

    Object.values(officialRecords).forEach(setWinPct);
    Object.values(allPlayRecords).forEach(setWinPct);
    Object.values(categoryRecords).forEach(teamCategories => {
      Object.values(teamCategories).forEach(setWinPct);
    });

    const categoryKings: Record<string, RankedRecord[]> = {};
    categories.forEach(category => {
      categoryKings[category] = Object.entries(categoryRecords)
        .map(([team, records]) => ({ team, ...records[category] }))
        .sort(byWinPct);
    });

    const weeks = [...byWeek.keys()].sort((a, b) => a - b);

    const luckIndex = Object.keys(officialRecords).map(team => {
      const actualPoints = Number(officialRecords[team]?.points || 0);
      const allPlayPct = Number(allPlayRecords[team]?.winPct || 0);
      const games = Number(officialRecords[team]?.games || 0);
      const expectedPoints = allPlayPct * games;

      return {
        team,
        actualPoints,
        expectedPoints,
        luck: actualPoints - expectedPoints
      };
    }).sort((a, b) => b.luck - a.luck || a.team.localeCompare(b.team));

    const powerRankings = Object.keys(officialRecords).map(team => {
      const allPlayPct = Number(allPlayRecords[team]?.winPct || 0);

      const categoryList = Object.values(categoryRecords[team] ?? {});
      const categoryPct = categoryList.length
        ? categoryList.reduce((sum, record) => sum + Number(record.winPct || 0), 0) / categoryList.length
        : 0;

      const recentRows = rows
        .filter(row => row.team === team)
        .sort((a, b) => Number(a.week) - Number(b.week))
        .slice(-4);

      let recentPoints = 0;
      recentRows.forEach(row => {
        const outcome = matchupOutcome(row);
        if (outcome === "win") recentPoints += 1;
        else if (outcome === "tie") recentPoints += 0.5;
      });

      const recentPct = recentRows.length ? recentPoints / recentRows.length : 0;
      // Same weighting as league-analytics.js.
      const rating = (allPlayPct * 0.50) + (categoryPct * 0.30) + (recentPct * 0.20);

      return { team, allPlayPct, categoryPct, recentPct, rating };
    }).sort((a, b) => b.rating - a.rating || a.team.localeCompare(b.team));

    return {
      season,
      source,
      rows,
      weeks,
      categories,
      categoryRules: rules,
      hittingCategories,
      pitchingCategories,
      officialRecords,
      allPlayRecords,
      categoryRecords,
      categoryKings,
      luckIndex,
      powerRankings
    };
  }

  // All-play records using only a subset of categories (e.g. hitting only).
  function getSubsetStrength(rows: WeeklyRow[], categories: string[], rules: Rules) {
    const records: TeamRecords = {};

    for (const weekRows of groupRowsByWeek(rows).values()) {
      forEachPair(weekRows, (a, b) => {
        const { scoreA, scoreB } = compareTeamsOn(a, b, categories, rules);
        addHeadToHead(ensureRecord(records, a.team), ensureRecord(records, b.team), scoreA - scoreB);
      });
    }

    Object.values(records).forEach(setWinPct);

    const ranking = Object.entries(records)
      .map(([team, record]) => ({ team, ...record }))
      .sort(byWinPct);

    return { records, ranking };
  }

  // Each team's all-play rank for every week.
  function getWeeklyAllPlayRanks(rows: WeeklyRow[], categories: string[], rules: Rules) {
    const output: WeeklyRank[] = [];

    [...groupRowsByWeek(rows).entries()]
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .forEach(([week, weekRows]) => {
        const records: Record<string, RankedRecord> = {};
        const ensure = (team: string) => {
          if (!records[team]) records[team] = { team, ...emptyRecord() };
          return records[team];
        };

        forEachPair(weekRows, (a, b) => {
          const { scoreA, scoreB } = compareTeamsOn(a, b, categories, rules);
          addHeadToHead(ensure(a.team), ensure(b.team), scoreA - scoreB);
        });

        Object.values(records)
          .sort((a, b) => b.points - a.points || b.wins - a.wins || a.team.localeCompare(b.team))
          .forEach((record, index) => {
            output.push({
              week: Number(week),
              rank: index + 1,
              ...record,
              winPct: record.games ? record.points / record.games : 0
            });
          });
      });

    return output;
  }

  function sortedAllPlayFor(data: SeasonData) {
    if (!data) return [];
    return Object.entries(data.allPlayRecords || {})
      .map(([team, record]) => ({ team, ...record }))
      .sort(byWinPct);
  }

  function powerMapFor(data: SeasonData) {
    return Object.fromEntries((data?.powerRankings || []).map(row => [row.team, row]));
  }

  function allPlayMapFor(data: SeasonData) {
    return Object.fromEntries(sortedAllPlayFor(data).map(row => [row.team, row]));
  }

  function yahooAnalytics(season: number) {
    return yahooHistory[season]?.analytics || null;
  }

  function yahooAllRows(season: number) {
    return yahooHistory[season]?.allRows || [];
  }

  function getSeasonData(season: string | number) {
    const isYahooSeason = YAHOO_SEASONS.some(year => String(year) === String(season));
    return isYahooSeason ? yahooAnalytics(Number(season)) : latestAnalytics;
  }

  function teamHasSeasonData(team: string, season: string) {
    const data = getSeasonData(season);
    return Boolean(data?.rows?.some(row => row.team === team));
  }

  function preferredSeasonForTeam(team: string, requestedSeason?: string) {
    if (requestedSeason && teamHasSeasonData(team, requestedSeason)) {
      return String(requestedSeason);
    }

    return ["2026", "2025", "2024", "2023"]
      .find(season => teamHasSeasonData(team, season))
      || String(requestedSeason || "2026");
  }

  function withPhaseDefaults(row: WeeklyRow, phase = "regular"): WeeklyRow {
    return { ...row, phase: row.phase || phase, round: row.round || "" };
  }

  function withCurrentSeasonDefaults(row: WeeklyRow, phase = "regular"): WeeklyRow {
    return { ...withPhaseDefaults(row, phase), season: row.season || CURRENT_SEASON };
  }

  // Every imported matchup row across all seasons, playoffs included.
  function trackedHistoryRows() {
    const currentRows = latestAnalytics?.allRows || latestAnalytics?.rows || [];

    return [
      ...yahooAllRows(2025),
      ...yahooAllRows(2024),
      ...yahooAllRows(2023),
      ...currentRows.map(row => withCurrentSeasonDefaults(row))
    ];
  }

  function franchiseTeams() {
    return [...new Set(trackedHistoryRows().map(row => row.team).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
  }

  // 2023 week-by-week data is incomplete, so its regular-season record comes from Yahoo's final standings.
  function finalStandings2023(team: string) {
    const record = snapshots.finalRegularRecords2023?.[team];
    if (!record) return null;

    return {
      wins: Number(record.wins || 0),
      losses: Number(record.losses || 0),
      ties: Number(record.ties || 0),
      games: Number(record.games || 0),
      points: Number(record.points ?? (Number(record.wins || 0) + Number(record.ties || 0) * 0.5)),
      winPct: Number(record.winPct || 0)
    };
  }

  // A team's record, optionally narrowed to one opponent, one season, and/or one phase ("regular" | "playoffs" | "all").
  function franchiseRecord(team: string, opponent: string | null = null, season: number | string | null = null, phase = "all") {
    const allRows = trackedHistoryRows();
    const rowFilter = (row: WeeklyRow) => {
      if (row.team !== team) return false;
      if (opponent && row.opponent !== opponent) return false;
      if (season && Number(row.season) !== Number(season)) return false;
      if (phase !== "all" && historyPhase(row) !== phase) return false;
      return true;
    };

    // Opponent-specific H2H is based strictly on imported matchup rows.
    if (opponent) {
      return recordFromRows(allRows.filter(rowFilter));
    }

    const standings2023 = finalStandings2023(team);

    if (season && Number(season) === 2023 && standings2023) {
      if (phase === "regular") return standings2023;

      const playoffs2023 = recordFromRows(allRows.filter(row =>
        row.team === team &&
        Number(row.season) === 2023 &&
        isPlayoffRow(row)
      ));
      return phase === "playoffs" ? playoffs2023 : combineRecords(standings2023, playoffs2023);
    }

    if (!season && standings2023 && (phase === "all" || phase === "regular")) {
      const non2023RegularRows = allRows.filter(row => {
        if (row.team !== team) return false;
        if (Number(row.season) === 2023 && historyPhase(row) === "regular") return false;
        if (phase === "regular" && historyPhase(row) !== "regular") return false;
        return true;
      });

      return combineRecords(recordFromRows(non2023RegularRows), standings2023);
    }

    return recordFromRows(allRows.filter(rowFilter));
  }

  function currentPlayoffRows() {
    return (latestAnalytics?.allRows || latestAnalytics?.rows || []).filter(isPlayoffRow);
  }

  function currentPlayoffRounds() {
    return [...new Set(
      currentPlayoffRows()
        .map(row => String(row.round || "").trim())
        .filter(Boolean)
    )];
  }

  // e.g. "Reg Weeks 1–21 · Playoffs Round 1 · Semifinals" (or "21 reg + R1+Semifinals" when compact).
  function currentSeasonStatusLabel(compact = false) {
    const regularWeeks = latestAnalytics?.weeks || [];
    const playoffRows = currentPlayoffRows();
    const rounds = currentPlayoffRounds();

    if (!regularWeeks.length) return compact ? "No reg data" : "No regular-season weeks imported";

    const regLabel = compact
      ? `${regularWeeks.length} reg`
      : `Reg Weeks ${weekSpan(regularWeeks)}`;

    if (!playoffRows.length) return regLabel;

    const roundLabel = rounds.length
      ? (compact
        ? rounds.map(round => round.replace(/^Round\s*/i, "R")).join("+")
        : rounds.join(" · "))
      : (compact ? "PO" : "Playoffs underway");

    return compact
      ? `${regLabel} + ${roundLabel}`
      : `${regLabel} · Playoffs ${roundLabel}`;
  }

  function derivedRegularSeasonFirst(season: number | string) {
    const teams = [...new Set(
      trackedHistoryRows()
        .filter(row => Number(row.season) === Number(season) && historyPhase(row) === "regular")
        .map(row => row.team)
        .filter(Boolean)
    )];

    const ranked = teams.map(team => ({
      team,
      record: franchiseRecord(team, null, season, "regular")
    })).sort((a, b) =>
      b.record.winPct - a.record.winPct ||
      b.record.wins - a.record.wins ||
      a.record.losses - b.record.losses ||
      a.team.localeCompare(b.team)
    );

    return ranked[0]?.team || null;
  }

  // Completed seasons from data/history/season-results.js, newest first.
  function knownSeasonResults(): SeasonResult[] {
    if (!Array.isArray(snapshots.results)) return [];

    return [...snapshots.results]
      .map(result => ({
        ...result,
        regularSeasonFirst: result.regularSeasonFirst || derivedRegularSeasonFirst(result.season)
      }))
      .sort((a, b) => Number(b.season) - Number(a.season));
  }

  // Four headline numbers for a season in the History archive: label, value, team.
  function historyTiles(data: SeasonData) {
    const allPlay = sortedAllPlayFor(data)[0];
    const power = data.powerRankings[0];
    const luckiest = data.luckIndex[0];
    const unluckiest = data.luckIndex.at(-1);
    return [
      { label: "All-Play King", team: allPlay?.team, value: allPlay ? formatPct(allPlay.winPct) : "—", tone: "" },
      { label: "Power #1", team: power?.team, value: power ? (power.rating * 100).toFixed(1) : "—", tone: "" },
      { label: "Luckiest", team: luckiest?.team, value: luckiest ? formatSigned(luckiest.luck) : "—", tone: "is-up" },
      { label: "Unluckiest", team: unluckiest?.team, value: unluckiest ? formatSigned(unluckiest.luck) : "—", tone: "is-down" },
    ];
  }

  function boardRange(season: number, weeks: number[]) {
    if (season === CURRENT_SEASON) return currentSeasonStatusLabel();
    if (!weeks.length) return String(season);
    if (season !== 2025 && yahooAllRows(season).some(isPlayoffRow)) return `Reg Weeks ${weekSpan(weeks)} · Playoffs complete`;
    return season !== 2025 && weeks.length === 1 ? `Week ${weeks[0]}` : `Weeks ${weekSpan(weeks)}`;
  }

  // 2025 vs 2026 All-Play and Power comparison table.
  function franchiseTrend(currentData: SeasonData, historyData: SeasonData | null) {
    if (!currentData || !historyData) return [];

    const currentPower = powerMapFor(currentData);
    const historyPower = powerMapFor(historyData);
    const currentAllPlay = allPlayMapFor(currentData);
    const historyAllPlay = allPlayMapFor(historyData);

    const teams = [...new Set([
      ...Object.keys(currentPower),
      ...Object.keys(historyPower),
      ...Object.keys(currentAllPlay),
      ...Object.keys(historyAllPlay)
    ])];

    teams.sort((a, b) => {
      const aRating = Number(currentPower[a]?.rating || 0);
      const bRating = Number(currentPower[b]?.rating || 0);
      return bRating - aRating || a.localeCompare(b);
    });

    const deltaClass = (value: number) => value > 0.001 ? "is-up" : value < -0.001 ? "is-down" : "";
    const signedOne = (value: number) => `${value > 0 ? "+" : ""}${value.toFixed(1)}`;

    return teams.map(team => {
      const ap25 = Number(historyAllPlay[team]?.winPct || 0);
      const ap26 = Number(currentAllPlay[team]?.winPct || 0);
      const power25 = Number(historyPower[team]?.rating || 0) * 100;
      const power26 = Number(currentPower[team]?.rating || 0) * 100;
      const apDelta = (ap26 - ap25) * 100;
      const powerDelta = power26 - power25;

      return { team, ap25: formatPct(ap25), ap26: formatPct(ap26), power25: power25.toFixed(1), power26: power26.toFixed(1), apDelta: signedOne(apDelta), powerDelta: signedOne(powerDelta), apTone: deltaClass(apDelta), powerTone: deltaClass(powerDelta) };
    });
  }

  function placementCount(team: string, field: Finish) {
    return knownSeasonResults().filter(result => result?.[field] === team).length;
  }

  // Teams no longer in the league have no current logo in data/team-logos.js.
  function isFormerTeam(team: string) {
    return !snapshots.teamLogos?.[team];
  }

  function franchiseResume(phase: string) {
    const records = franchiseTeams().map(team => ({
      team,
      former: isFormerTeam(team),
      record: franchiseRecord(team, null, null, phase)
    })).sort((a, b) =>
      Number(a.former) - Number(b.former) ||
      Number(b.record.games > 0) - Number(a.record.games > 0) ||
      b.record.winPct - a.record.winPct ||
      b.record.wins - a.record.wins ||
      a.team.localeCompare(b.team)
    );

    const seasons = [...new Set(trackedHistoryRows().map(row => Number(row.season)).filter(Number.isFinite))]
      .sort((a, b) => a - b);

    let rank = 0;
    return {
      range: seasons.length ? `Every ${phase === "playoffs" ? "playoff matchup" : phase === "regular" ? "regular-season matchup" : "matchup"} since ${seasons[0]}` : "Every matchup",
      rows: records.map(({ team, former, record }) => ({
        team, former, rank: former ? null : ++rank,
        record: record.games ? formatRecord(record) : "—",
        pct: record.games ? record.winPct * 100 : null,
        medals: Object.entries(PLACEMENT_META).map(([field, meta]) => ({ field, ...meta, count: placementCount(team, field as Finish) })),
      })),
    };
  }

  // One season's standings: regular-season record, playoff record, and final finish.
  function seasonStandings(season: number) {
    const seasonTeams = new Set(trackedHistoryRows()
      .filter(row => Number(row.season) === Number(season))
      .map(row => row.team)
      .filter(Boolean));
    if (Number(season) === 2023) {
      Object.keys(snapshots.finalRegularRecords2023 || {}).forEach(team => seasonTeams.add(team));
    }

    const result = knownSeasonResults().find(row => Number(row.season) === season);
    const finishes: [Finish, string, string][] = [
      ["champion", "🏆", "Champion"],
      ["runnerUp", "🥈", "Runner-up"],
      ["thirdPlace", "🥉", "Third place"],
      ["regularSeasonFirst", "👑", "Best regular season"]
    ];
    const rows = [...seasonTeams].map(team => ({
      team,
      regular: franchiseRecord(team, null, season, "regular"),
      playoffs: franchiseRecord(team, null, season, "playoffs")
    })).sort((a, b) =>
      b.regular.winPct - a.regular.winPct ||
      b.regular.wins - a.regular.wins ||
      a.team.localeCompare(b.team)
    );

    return rows.map(row => ({
      team: row.team,
      regular: formatRecord(row.regular),
      pct: row.regular.winPct * 100,
      playoffs: row.playoffs.games ? formatRecord(row.playoffs) : "—",
      badges: finishes.filter(([field]) => result?.[field] === row.team).map(([field, icon, label]) => ({ field, icon, label })),
    }));
  }

  function headToHead(team: string) {
    const overall = franchiseRecord(team);
    const regular = franchiseRecord(team, null, null, "regular");
    const playoffs = franchiseRecord(team, null, null, "playoffs");


    const matchups = franchiseTeams()
      .filter(opponent => opponent !== team)
      .map(opponent => ({
        opponent,
        allTime: franchiseRecord(team, opponent),
        regular: franchiseRecord(team, opponent, null, "regular"),
        playoffs: franchiseRecord(team, opponent, null, "playoffs")
      }))
      .filter(matchup => matchup.allTime.games > 0)
      .sort((a, b) => b.allTime.winPct - a.allTime.winPct || b.allTime.games - a.allTime.games);

    // Season-by-season split, shown on hover.
    const seasonSplits = (opponent: string) => [...new Set(
      trackedHistoryRows()
        .filter(row => row.team === team && row.opponent === opponent)
        .map(row => Number(row.season))
        .filter(Number.isFinite)
    )].sort((a, b) => a - b)
      .map(season => `${season}: ${formatRecord(franchiseRecord(team, opponent, season))}`)
      .join(" · ");

    return {
      overall: formatRecord(overall), regular: formatRecord(regular),
      playoffs: playoffs.games ? formatRecord(playoffs) + " playoffs" : "no playoff games",
      rows: matchups.map(({ opponent, allTime, regular, playoffs }) => ({
        opponent, split: seasonSplits(opponent), allTime,
        record: formatRecord(allTime), pct: formatPct(allTime.winPct),
        regular: regular.games ? formatRecord(regular) : "—",
        playoffs: playoffs.games ? formatRecord(playoffs) : "—",
        hasPlayoffs: playoffs.games > 0,
      })),
    };
  }

  function getVerdict(profile: { powerRank: number; luck: number; allPlayPct: number; avgWeeklyRank: number; volatility: number }) {
    if (profile.luck <= -1 && profile.allPlayPct >= 0.55) return "Better Than The Record";
    if (profile.luck >= 1 && profile.allPlayPct < 0.55) return "Schedule Merchant";
    if (profile.powerRank <= 3 && profile.avgWeeklyRank <= 4) return "Legit Contender";
    if (profile.avgWeeklyRank <= 3) return "Weekly Problem";
    if (profile.avgWeeklyRank >= 8) return "Basement Energy";
    if (profile.volatility >= 3) return "Pure Chaos";
    return "Dangerous Enough";
  }

  function buildTeamProfile(data: SeasonData, team: string) {
    const powerIndex = data.powerRankings.findIndex(row => row.team === team);
    const power = data.powerRankings[powerIndex];
    const allPlay = data.allPlayRecords[team];
    const luckRow = data.luckIndex.find(row => row.team === team) || { luck: 0, expectedPoints: 0, actualPoints: 0 };

    const hitting = getSubsetStrength(data.rows, data.hittingCategories || HITTING_CATEGORIES, data.categoryRules);
    const pitching = getSubsetStrength(data.rows, data.pitchingCategories || PITCHING_CATEGORIES, data.categoryRules);

    const weeklyRanks = getWeeklyAllPlayRanks(data.rows, data.categories, data.categoryRules)
      .filter(row => row.team === team)
      .sort((a, b) => a.week - b.week);

    const avgWeeklyRank = weeklyRanks.length
      ? weeklyRanks.reduce((sum, row) => sum + row.rank, 0) / weeklyRanks.length
      : 0;

    // Standard deviation of weekly rank.
    const volatility = weeklyRanks.length
      ? Math.sqrt(weeklyRanks.reduce((sum, row) => sum + Math.pow(row.rank - avgWeeklyRank, 2), 0) / weeklyRanks.length)
      : 0;

    const categoryRows = Object.entries(data.categoryRecords[team] || {})
      .map(([category, record]) => ({ category, ...record }))
      .sort((a, b) => b.winPct - a.winPct);

    const teamRows = data.rows
      .filter(row => row.team === team)
      .sort((a, b) => Number(a.week) - Number(b.week));

    let blowoutWins = 0;
    let blowoutLosses = 0;
    teamRows.forEach(row => {
      const diff = Number(row.official_score_for) - Number(row.official_score_against);
      if (diff >= 6) blowoutWins += 1;
      if (diff <= -6) blowoutLosses += 1;
    });

    const recentForm = teamRows.slice(-4).map(row => {
      const outcome = matchupOutcome(row);
      return {
        week: Number(row.week),
        result: outcome === "win" ? "W" : outcome === "loss" ? "L" : "T",
        score: `${Number(row.official_score_for)}-${Number(row.official_score_against)}`
      };
    });

    const profile = {
      team,
      season: data.season || CURRENT_SEASON,
      source: data.source || "fantrax",
      trackedWeeks: [...new Set(data.rows.map(row => Number(row.week)))].filter(Number.isFinite).sort((a, b) => a - b),
      powerRank: powerIndex >= 0 ? powerIndex + 1 : 0,
      powerRating: Number(power?.rating || 0) * 100,
      allPlayRecord: allPlay,
      allPlayPct: Number(allPlay?.winPct || 0),
      luck: Number(luckRow.luck || 0),
      expectedPoints: Number(luckRow.expectedPoints || 0),
      hittingRank: hitting.ranking.findIndex(row => row.team === team) + 1,
      pitchingRank: pitching.ranking.findIndex(row => row.team === team) + 1,
      hittingPct: Number(hitting.records[team]?.winPct || 0),
      pitchingPct: Number(pitching.records[team]?.winPct || 0),
      avgWeeklyRank,
      volatility,
      bestWeek: [...weeklyRanks].sort((a, b) => a.rank - b.rank || b.points - a.points)[0],
      worstWeek: [...weeklyRanks].sort((a, b) => b.rank - a.rank || a.points - b.points)[0],
      bestCategory: categoryRows[0],
      worstCategory: categoryRows[categoryRows.length - 1],
      top3Finishes: weeklyRanks.filter(row => row.rank <= 3).length,
      blowoutWins,
      blowoutLosses,
      recentForm,
      weeklyRanks
    };

    return { ...profile, verdict: getVerdict(profile) };
  }

  // Short note on how the season's numbers are calculated, shown under "More stats".
  function profileSeasonNote(profile: { season: number; source: string }) {
    if (profile.source === "yahoo") {
      return `${profile.season} used Yahoo scoring (including BSV and SV+H), so it isn't compared directly with 2026 Fantrax ratings.`;
    }
    if (currentPlayoffRows().length) {
      return "Records include playoffs. All-Play, Luck, Power, and weekly ranks use the regular season only.";
    }
    return "";
  }

  function profileBody(team: string, season: string) {
    const data = getSeasonData(season);
    if (!data) return null;
    const profile = buildTeamProfile(data, team);
    const year = Number(profile.season);
    const overall = franchiseRecord(team, null, year, "all");
    const regular = franchiseRecord(team, null, year, "regular");
    const playoffs = franchiseRecord(team, null, year, "playoffs");
    const weekLabel = (week?: WeeklyRank) => week ? `Week ${week.week} · #${week.rank}` : "—";
    const categoryLabel = (category?: { category: string; winPct: number }) => category ? `${category.category} · ${formatPct(category.winPct)}` : "—";
    const seasons = ["2026", ...[2025, 2024, 2023].filter(year => yahooAnalytics(year)).map(String)]
      .filter(season => teamHasSeasonData(team, season));
    const keys = [
      { label: "Record", value: formatRecord(overall), note: playoffs.games ? `Playoffs ${formatRecord(playoffs)}` : "Regular season", tone: "" },
      { label: "Power rank", value: `#${profile.powerRank || "—"}`, note: `${profile.powerRating.toFixed(1)} rating`, tone: profile.powerRank && profile.powerRank <= 3 ? "is-up" : "" },
      { label: "All-Play", value: formatPct(profile.allPlayPct), note: formatRecord(profile.allPlayRecord), tone: "" },
      { label: "Luck", value: formatSigned(profile.luck), note: `${profile.expectedPoints.toFixed(1)} expected wins`, tone: profile.luck >= 0 ? "is-up" : "is-down" },
    ];
    const teamCount = Math.max(10, ...profile.weeklyRanks.map(row => row.rank));
    const middle = (teamCount + 1) / 2;
    const ranks = profile.weeklyRanks.map(row => ({
      week: Number(row.week), up: row.rank < middle,
      size: Math.max(4, Math.abs(middle - row.rank) / (middle - 1) * 50),
      tip: `Week ${row.week}: #${row.rank} of ${teamCount}`,
    }));
    const details = [
      ["Hitting rank", `#${profile.hittingRank} · ${formatPct(profile.hittingPct)}`],
      ["Pitching rank", `#${profile.pitchingRank} · ${formatPct(profile.pitchingPct)}`],
      ["Best week", weekLabel(profile.bestWeek)],
      ["Worst week", weekLabel(profile.worstWeek)],
      ["Best category", categoryLabel(profile.bestCategory)],
      ["Weakest category", categoryLabel(profile.worstCategory)],
      ["Top-3 weeks", `${profile.top3Finishes} of ${profile.weeklyRanks.length}`],
      ["Blowouts", `${profile.blowoutWins} won · ${profile.blowoutLosses} lost`],
    ];
    return {
      year, source: String(profile.source), verdict: String(profile.verdict), seasons, keys, ranks, teamCount,
      averageRank: profile.avgWeeklyRank.toFixed(1),
      regularRecord: formatRecord(regular), recentForm: profile.recentForm, details,
      note: profileSeasonNote(profile),
    };
  }

  latestAnalytics = {
    ...data, season: CURRENT_SEASON, source: "fantrax",
    hittingCategories: HITTING_CATEGORIES, pitchingCategories: PITCHING_CATEGORIES,
    weeks: [...new Set(data.rows.map(row => Number(row.week)))].filter(Number.isFinite).sort((a, b) => a - b),
    allRows: data.allRows.map(row => withCurrentSeasonDefaults(row)),
    regularRows: data.regularRows.map(row => withCurrentSeasonDefaults(row)),
    playoffRows: data.playoffRows.map(row => withCurrentSeasonDefaults(row, "playoffs")),
  };
  for (const season of YAHOO_SEASONS) {
    const rows = snapshots.yahooRows[season];
    if (!rows?.length) continue;
    const allRows = rows.map(row => withPhaseDefaults(row));
    const analytics = buildGenericSeasonAnalytics(allRows.filter(row => !isPlayoffRow(row)), {
      categories: [...YAHOO_HITTING_CATEGORIES, ...YAHOO_PITCHING_CATEGORIES],
      rules: YAHOO_RULES,
      hittingCategories: YAHOO_HITTING_CATEGORIES,
      pitchingCategories: YAHOO_PITCHING_CATEGORIES,
      season,
      source: "yahoo",
    });
    yahooHistory[season] = { analytics, allRows };
  }

  function seasonBoard(season: number) {
    const data = getSeasonData(season);
    if (!data) return null;
    return {
      range: boardRange(season, data.weeks),
      tiles: historyTiles(data),
      chart: chartData(data),
      standings: seasonStandings(season),
    };
  }

  function trophyRoom() {
    const past = knownSeasonResults().filter((result): result is SeasonResult & { champion: string } => !!result.champion);
    const totals: Record<string, number> = {};
    past.forEach(result => { totals[result.champion] = (totals[result.champion] || 0) + 1; });
    const missing = [...new Set(trackedHistoryRows().map(row => Number(row.season)).filter(Number.isFinite))]
      .filter(season => !past.some(result => Number(result.season) === season)).sort();
    return {
      past: past.map(result => ({
        season: result.season, champion: result.champion,
        places: [
          { icon: "🥈", label: "Runner-up", team: result.runnerUp },
          { icon: "🥉", label: "Third", team: result.thirdPlace },
          { icon: "👑", label: "Reg. season #1", team: result.regularSeasonFirst },
        ].filter((place): place is { icon: string; label: string; team: string } => !!place.team),
      })),
      titles: Object.entries(totals).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
      missing,
    };
  }

  function finalStandings(season: number) {
    const result = knownSeasonResults().find(result => Number(result.season) === season);
    if (!Array.isArray(result?.finalStandings)) return [];
    return result.finalStandings.map(([rank, team]) => ({
      rank, team, finish: team === result.champion ? "🏆" : team === result.runnerUp ? "🥈" : team === result.thirdPlace ? "🥉" : "—",
    }));
  }

  return {
    current: { ...latestAnalytics, season: CURRENT_SEASON },
    franchiseRecord, franchiseTeams, knownSeasonResults, trackedHistoryRows, logoFor,
    profileBody: (team: string, season: string) => profileBody(team, preferredSeasonForTeam(team, season)),
    seasonBoard, franchiseResume, headToHead, trophyRoom, finalStandings,
    medals: Object.entries(PLACEMENT_META).map(([field, meta]) => ({
      field, label: meta.label,
      header: ({ Gold: "1st", Silver: "2nd", Bronze: "3rd" })[meta.header] ?? meta.header,
    })),
    franchiseTrend: () => franchiseTrend(latestAnalytics, yahooAnalytics(2025)),
  };
}
