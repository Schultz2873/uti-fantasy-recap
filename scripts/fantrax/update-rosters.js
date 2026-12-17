/*
  Saves every UTI team's current Fantrax roster to data/rosters.js for the team pages.

  Run: node scripts/fantrax/update-rosters.js
  Set FANTRAX_API_KEY in the runtime environment for both export modes.
  Each player is [slot, status, name, MLB team, position, MLB player ID]:
    slot     roster spot (C, 1B, OF, CI, MI, UT, SP, RP, P, ...)
    status   ACTIVE, RESERVE, INJURED_RESERVE, or MINORS
    position the player's main position (a P slot holds a starter when this is SP)
    MLB ID   from the MLB Stats API, used for headshots (null when not found)
*/
const fs = require("fs");
const path = require("path");
const { fantraxApi } = require("./fantrax-api.cts");

// League IDs live in scripts/fantrax/fantrax-config.js (Fantrax gives the league a new ID each season).
const { leagues, rosterLeague: LEAGUE_ID, rosterSeason } = require("./fantrax-config.js");
const ROOT = path.join(__dirname, "../..");
const OUT_FILE = path.join(ROOT, "data/rosters.js");
// Reviewed against the existing roster crosswalk and MLB's individual player records.
// These catalog IDs are Fantrax roster asset IDs, including their position context.
const VERIFIED_MLB_IDS = {
  "05ucd": 695243, "05h2u": 683003, "04fhb": 677594, "0414g": 671277,
  "03div": 656641, "04eor": 671922, "02mzg": 571970, "01ub6": 608070,
  "02my5": 621242, "04ru7": 678246,
};

async function getJson(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "UTIFantasyRecap/1.0" }, signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return response.json();
}

// Team names as the rest of the site spells them (the weekly stats), so "This is Mizerable" becomes "This Is Mizerable".
function siteTeamNames() {
  const sandbox = {};
  new Function("window", fs.readFileSync(path.join(ROOT, "data/weekly-team-stats.js"), "utf8"))(sandbox);
  return [...new Set((sandbox.UTI_WEEKLY_TEAM_STATS || []).map(row => row.team))];
}

function normalizeName(name) {
  return String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.'’]/g, "")
    .replace(/-[PH]$/, "") // Fantrax lists two-way players twice: "Shohei Ohtani-P" and "Shohei Ohtani-H"
    .replace(/\s+(jr|sr|ii|iii|iv)$/i, "").replace(/\s+/g, " ").toLowerCase().trim();
}

// Fantrax and MLB sometimes disagree on first names ("Jake Latz" vs "Jacob Latz").
// Roster slots used by the Team lineup.
const NICKNAMES = [
  ["jake", "jacob"], ["mike", "michael"], ["matt", "matthew"], ["nick", "nicholas"], ["alex", "alexander"],
  ["josh", "joshua"], ["zach", "zachary"], ["chris", "christopher"], ["dan", "daniel"], ["danny", "daniel"],
  ["joe", "joseph"], ["tom", "thomas"], ["will", "william"], ["rob", "robert"], ["sam", "samuel"],
  ["ben", "benjamin"], ["tony", "anthony"], ["andy", "andrew"], ["drew", "andrew"], ["greg", "gregory"],
  ["jon", "jonathan"], ["jeff", "jeffrey"], ["ken", "kenneth"], ["cam", "cameron"], ["ed", "edward"],
  ["eddie", "edward"], ["steve", "steven"], ["dave", "david"], ["jim", "james"], ["pat", "patrick"]
];

// The normalized name, then the same name with each other form of the first name.
function nameVariants(key) {
  const [first, ...rest] = key.split(" ");
  const others = NICKNAMES.flatMap(([short, full]) => first === short ? [full] : first === full ? [short] : []);
  return [key, ...others.map(name => [name, ...rest].join(" "))];
}

// normalized name → MLB player ID, from MLB and the minors (this season first, then last season
// for players who missed this one, e.g. injured all year).
async function mlbPlayerIds(strict = false) {
  const ids = new Map();
  const year = new Date().getFullYear();
  for (const season of [year, year - 1]) {
    for (const sport of [1, 11, 12, 13, 14, 16]) {
      const data = await getJson(`https://statsapi.mlb.com/api/v1/sports/${sport}/players?season=${season}`)
        .catch(error => { if (strict) throw error; return {}; });
      if (strict && !Array.isArray(data.people)) throw new Error("Invalid MLB identities response");
      (data.people || []).forEach(person => {
        const key = normalizeName(person.fullName);
        if (!ids.has(key)) ids.set(key, person.id);
        else if (strict && ids.get(key) !== person.id) ids.set(key, null);
      });
    }
  }
  return ids;
}

// Fantrax lists names as "Last, First" (e.g. "Acuna Jr., Ronald").
function displayName(fantraxName = "") {
  const [last, first] = fantraxName.split(", ");
  return first ? `${first} ${last}` : fantraxName;
}

async function main() {
  if (process.argv[2] === "--sync-export") {
    if (process.argv.length !== 4) throw new Error("Usage: update-rosters.js --sync-export <output.json>");
    return exportForSync(process.argv[3]);
  }
  const [rosters, players, mlbIds] = await Promise.all([
    fantraxApi("getTeamRosters", { leagueId: LEAGUE_ID }),
    fantraxApi("getPlayerIds", { sport: "MLB" }),
    mlbPlayerIds()
  ]);

  const known = siteTeamNames();
  const siteName = name => known.find(team => team.toLowerCase() === String(name).toLowerCase()) || name;

  const teams = {};
  Object.values(rosters.rosters || {}).forEach(roster => {
    teams[siteName(roster.teamName)] = roster.rosterItems.map(item => {
      const player = players[item.id] || {};
      const name = displayName(player.name || item.id);
      const mlbId = nameVariants(normalizeName(name)).map(key => mlbIds.get(key)).find(Boolean) || null;
      return [item.position, item.status, name, player.team || "", player.position || item.position, mlbId];
    });
  });

  const updated = new Date().toISOString().slice(0, 10);
  const js = [
    "// Generated by scripts/fantrax/update-rosters.js from Fantrax. Don't edit by hand.",
    "// Each player: [slot, status, name, MLB team, position, MLB player ID].",
    // One player per line keeps the weekly diffs readable.
    "window.UTI_ROSTERS = {",
    `  "updated": ${JSON.stringify(updated)},`,
    "  \"teams\": {",
    Object.entries(teams)
      .map(([team, list]) => `    ${JSON.stringify(team)}: [\n${list.map(player => `      ${JSON.stringify(player)}`).join(",\n")}\n    ]`)
      .join(",\n"),
    "  }",
    "};",
    ""
  ].join("\n");
  fs.writeFileSync(OUT_FILE, js);
  const all = Object.values(teams).flat();
  const missing = all.filter(player => !player[5]).map(player => player[2]);
  console.log(`Saved ${Object.keys(teams).length} rosters (${all.length} players, ${all.length - missing.length} with MLB IDs).`);
  if (missing.length) console.log(`No MLB ID: ${missing.join(", ")}`);
}

async function exportForSync(output) {
  if (leagues[rosterSeason] !== LEAGUE_ID) throw new Error("Invalid Fantrax roster season mapping");
  const collection = Promise.all([
    fantraxApi("getTeamRosters", { leagueId: LEAGUE_ID }),
    fantraxApi("getLeagueInfo", { leagueId: LEAGUE_ID }),
  ]).then(([rosters, league]) => ({ rosters, league, observedAt: new Date().toISOString() }));
  const [{ rosters, league, observedAt }, players, mlbIds] = await Promise.all([
    collection, fantraxApi("getPlayerIds", { sport: "MLB" }), mlbPlayerIds(true),
  ]);
  const officialTeams = league.teamInfo;
  const rosterTeams = Object.entries(rosters.rosters ?? {});
  if (!officialTeams || !rosterTeams.length || rosterTeams.length !== Object.keys(officialTeams).length) {
    throw new Error("Fantrax roster and league team coverage differ");
  }
  const teams = rosterTeams.map(([teamId, roster]) => {
    if (officialTeams[teamId]?.id !== teamId || officialTeams[teamId].name !== roster.teamName ||
        !Array.isArray(roster.rosterItems) || !roster.rosterItems.length) {
      throw new Error("Fantrax returned a malformed or incomplete team roster");
    }
    const entries = roster.rosterItems.map(item => {
      const player = players[item.id];
      if (!player?.name || player.fantraxId !== item.id) throw new Error("Fantrax roster player ID has no matching catalog entry");
      const name = displayName(player.name);
      return {
        fantraxId: item.id, name, slot: item.position, status: item.status, mlbTeam: player.team ?? "",
        position: player.position || item.position, mlbId: VERIFIED_MLB_IDS[item.id] ?? mlbIds.get(normalizeName(name)) ?? null,
      };
    });
    return { teamId, name: roster.teamName, entries };
  });
  fs.writeFileSync(output, JSON.stringify({
    format: "fantrax-rosters", version: 1, season: rosterSeason, leagueId: LEAGUE_ID, observedAt, teams,
  }) + "\n");
  console.log(`Exported ${teams.length} Fantrax teams for roster synchronization.`);
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
