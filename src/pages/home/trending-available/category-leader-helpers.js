// Shared browser helpers retained for the disabled Trending Available feature.
const MLB_STATS_API = "https://statsapi.mlb.com/api/v1";

let fantasyOwnersLookupCache = null;

/* ---------- Dates ---------- */

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function displayDate(date) {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric"
  });
}

// Before April there are no new MLB stats yet, so keep showing last season.
function getCurrentSeason() {
  const today = new Date();
  return today.getMonth() < 3 ? today.getFullYear() - 1 : today.getFullYear();
}

function getMonday(date) {
  const monday = new Date(date);
  const daysSinceMonday = (monday.getDay() + 6) % 7;

  monday.setDate(monday.getDate() - daysSinceMonday);
  monday.setHours(0, 0, 0, 0);

  return monday;
}

function toDateRange(startDate, endDate) {
  return {
    startDate,
    endDate,
    start: formatDate(startDate),
    end: formatDate(endDate)
  };
}

// Monday through Sunday of the current week.
function getWeeklyDateRange() {
  const startDate = getMonday(new Date());

  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + 6);
  endDate.setHours(23, 59, 59, 999);

  return toDateRange(startDate, endDate);
}

// The last `days` days, including today.
function getTrailingDateRange(days) {
  const endDate = new Date();
  endDate.setHours(23, 59, 59, 999);

  const startDate = new Date(endDate);
  startDate.setDate(endDate.getDate() - (days - 1));
  startDate.setHours(0, 0, 0, 0);

  return toDateRange(startDate, endDate);
}

// Every completed UTI matchup week this season, newest first.
function getSeasonWeekRanges() {
  const season = getCurrentSeason();
  const currentWeekStart = getWeeklyDateRange().startDate;
  const weeks = [];

  const addWeek = (weekNumber, startDate, endDate) => {
    weeks.push({
      label: `Week ${weekNumber}: ${displayDate(startDate)} - ${displayDate(endDate)}`,
      ...toDateRange(new Date(startDate), new Date(endDate))
    });
  };

  // UTI Week 1 is the long opening matchup: March 25 - April 5.
  const firstWeekStart = new Date(season, 2, 25);
  firstWeekStart.setHours(0, 0, 0, 0);

  const firstWeekEnd = new Date(season, 3, 5);
  firstWeekEnd.setHours(23, 59, 59, 999);

  if (firstWeekStart < currentWeekStart) {
    addWeek(1, firstWeekStart, firstWeekEnd);
  }

  // After that, every matchup week runs normal Monday - Sunday.
  const weekStart = new Date(season, 3, 6);
  weekStart.setHours(0, 0, 0, 0);

  for (let weekNumber = 2; weekStart < currentWeekStart; weekNumber++) {
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    addWeek(weekNumber, weekStart, weekEnd);
    weekStart.setDate(weekStart.getDate() + 7);
  }

  return weeks.reverse();
}

/* ---------- MLB Stats API ---------- */

async function fetchMlbStatSplits(params, errorMessage) {
  const query = Object.entries(params).map(([key, value]) => `${key}=${value}`).join("&");
  const response = await fetch(`${MLB_STATS_API}/stats?${query}`);

  if (!response.ok) {
    throw new Error(errorMessage);
  }

  const data = await response.json();
  return data.stats?.[0]?.splits || [];
}

// range is { start, end } as YYYY-MM-DD strings.
function fetchDateRangeStats(group, range) {
  return fetchMlbStatSplits({
    stats: "byDateRange",
    group,
    playerPool: "all",
    sportIds: 1,
    gameType: "R",
    startDate: range.start,
    endDate: range.end,
    limit: 1000
  }, `Could not load ${group} stats`);
}

function fetchSeasonStats(group) {
  return fetchMlbStatSplits({
    stats: "season",
    group,
    playerPool: "all",
    sportIds: 1,
    gameType: "R",
    season: getCurrentSeason(),
    limit: 5000
  }, `Could not load ${group} season stats`);
}

// Resolves to [hittingSplits, pitchingSplits] for a date range, or for the full season when range is null.
function fetchHittingAndPitchingStats(range) {
  return Promise.all(["hitting", "pitching"].map(group =>
    range ? fetchDateRangeStats(group, range) : fetchSeasonStats(group)
  ));
}

/* ---------- Stat math ---------- */

// MLB reports innings like "5.2" meaning 5 and 2/3.
function inningsToNumber(value) {
  if (!value) return 0;

  const [whole, partial] = String(value).split(".");
  const outs = Number(whole || 0) * 3 + Number(partial || 0);

  return outs / 3;
}

function getStatValue(player, category) {
  const stat = player.stat || {};

  if (category.custom === "nsb") {
    return Number(stat.stolenBases || 0) - Number(stat.caughtStealing || 0);
  }

  if (category.custom === "svhbs") {
    return Number(stat.saves || 0) + Number(stat.holds || 0) - Number(stat.blownSaves || 0);
  }

  if (category.stat === "inningsPitched") {
    return inningsToNumber(stat.inningsPitched);
  }

  return Number(stat[category.stat]);
}

// True when the player has at least `minValue` of `minStat` (e.g. 15 at-bats), or when there is no minimum.
function meetsMinimum(player, minStat, minValue) {
  if (!minStat) return true;

  const raw = player.stat?.[minStat];
  const value = minStat === "inningsPitched" ? inningsToNumber(raw) : Number(raw || 0);

  return value >= minValue;
}

// Players who pass `passesMinimum`, best first for the category.
function rankPlayersByCategory(players, category, passesMinimum) {
  return players
    .filter(passesMinimum)
    .map(player => ({
      player,
      value: getStatValue(player, category)
    }))
    .filter(item => Number.isFinite(item.value))
    .sort((a, b) => category.type === "min" ? a.value - b.value : b.value - a.value);
}

function formatLeaderValue(value, category) {
  if (category.label === "AVG" || category.label === "BAA") {
    return Number(value).toFixed(3).replace(/^0/, "");
  }

  if (typeof category.decimals === "number") {
    return Number(value).toFixed(category.decimals);
  }

  return value;
}

/* ---------- Player names + fantasy owners ---------- */

function normalizePlayerName(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s*-\s*[HP]\s*$/i, "") // Shohei Ohtani-H / Shohei Ohtani-P => Shohei Ohtani
    .replace(/[.'’]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b/gi, "")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

function getRosterPlayerName(entry) {
  if (!entry) return "";
  if (typeof entry === "string") return entry;
  if (typeof entry !== "object") return "";
  return entry.name || entry.playerName || entry.fullName || entry.player || entry.Player || entry.Name || "";
}

// MLB name -> name used in fantasy-owners.js, when they differ.
const PLAYER_NAME_ALIASES = {
  "jacob latz": "jake latz"
};

// Normalized player name -> UTI team, built from data/fantasy-owners.js.
// Supports either { "Player": "Team" } or [{ teamName, players: [...] }].
function getFantasyOwnersLookup() {
  if (fantasyOwnersLookupCache) {
    return fantasyOwnersLookupCache;
  }

  const ownersData = window.FANTASY_OWNERS || [];
  const lookup = {};

  if (Array.isArray(ownersData)) {
    ownersData.forEach(team => {
      const teamName = team?.teamName || team?.name || team?.owner || "";
      const roster = team?.players || team?.roster || [];

      roster.forEach(playerEntry => {
        const playerName = getRosterPlayerName(playerEntry);

        if (playerName && teamName) {
          lookup[normalizePlayerName(playerName)] = teamName;
        }
      });
    });
  } else if (ownersData && typeof ownersData === "object") {
    Object.entries(ownersData).forEach(([playerName, fantasyTeam]) => {
      if (typeof fantasyTeam === "string") {
        lookup[normalizePlayerName(playerName)] = fantasyTeam;
      }
    });
  }

  fantasyOwnersLookupCache = lookup;
  return fantasyOwnersLookupCache;
}

// The UTI team that rosters this player, or "" if he is available.
function getFantasyOwner(playerName) {
  const ownersLookup = getFantasyOwnersLookup();
  const normalizedName = normalizePlayerName(playerName);
  const aliasName = PLAYER_NAME_ALIASES[normalizedName] || normalizedName;

  return ownersLookup[aliasName] || ownersLookup[normalizedName] || "";
}

function getTeamLogo(teamName) {
  const logoPath = window.TEAM_LOGOS?.[teamName];

  if (!logoPath) {
    return "";
  }

  const isInToolsFolder = window.location.pathname.includes("/tools/");

  return isInToolsFolder && !logoPath.startsWith("../")
    ? `../${logoPath}`
    : logoPath;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/* ---------- Shared UI ---------- */

// Wires a group of buttons that share a data attribute (e.g. data-leader-mode) as a single-select toggle.
function setupModeToggle(attribute, defaultMode, onSelect) {
  const buttons = document.querySelectorAll(`[${attribute}]`);

  buttons.forEach(button => {
    button.addEventListener("click", () => {
      const mode = button.getAttribute(attribute) || defaultMode;

      buttons.forEach(modeButton => {
        const isActive = modeButton.getAttribute(attribute) === mode;
        modeButton.classList.toggle("active", isActive);
        modeButton.setAttribute("aria-pressed", String(isActive));
      });

      onSelect(mode);
    });
  });
}

function renderMessageCard(message) {
  return `
      <article class="article-card">
        <p class="article-summary">${message}</p>
      </article>
    `;
}
