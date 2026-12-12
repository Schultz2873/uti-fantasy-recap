import type { RosterEntryDto } from '../../shared/league-api/league-api-dtos';

type RosterAsset = Pick<RosterEntryDto, 'playerId' | 'assetId' | 'role' | 'fantraxPlayerIds'>;
export type RosterPlayer = [slot: string, status: string, name: string, mlbTeam: string, position: string, mlbId?: number | string, asset?: RosterAsset];
interface ShowRatings {
  game?: string;
  names?: Record<string, string>;
  ratings?: Record<string, number | [string, number][]>;
}
export interface LineupSnapshots {
  UTI_ROSTERS?: { updated?: string; teams: Record<string, RosterPlayer[]> };
  UTI_SHOW_RATINGS?: ShowRatings;
}

// Field spots follow the wide stadium reference; bullpens occupy the top 16%.
type Point = [number, number];
const FIELD_SPOTS: Record<string, Point[]> = {
  C: [[50, 94]],
  "1B": [[65, 73]],
  "2B": [[60, 61]],
  SS: [[40, 61]],
  "3B": [[35, 73]],
  // Leave the central UTI mowing design visible even with five outfielders.
  OF: [[25, 50], [27, 37], [50, 32], [73, 37], [75, 50]]
};
const PEN_SPOTS: Point[] = [[12, 9], [66, 9], [34, 9], [88, 9]]; // left pen, right pen, left, right
const PEN_SPOTS_FEW: Point[] = [[23, 9], [77, 9]];
const STATUS: Record<string, [string, string]> = { RESERVE: ["res", "Bench"], INJURED_RESERVE: ["il", "IL"], MINORS: ["minors", "Minors"] };
export const TIERS: [string, number, string][] = [["diamond", 85, "85+"], ["gold", 80, "80–84"], ["silver", 75, "75–79"], ["bronze", 65, "65–74"], ["common", 0, "≤64"]];
// Fantrax and The Show abbreviate a few MLB teams differently; used only to tell same-named players apart.
const TEAM_ALIASES: Record<string, string> = { CHW: "CWS", WSH: "WAS", ATH: "OAK" };

const ordinal = (n: number) => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");
// "Ozzie Albies" → "O. Albies", "Elly De La Cruz" → "E. De La Cruz", "Shohei Ohtani-P" → "S. Ohtani".
function shortName(name: string) {
  const words = name.replace(/-[PH]$/, "").replace(/ (Jr\.|Sr\.|II|III|IV)$/, "").split(" ");
  return words.length > 1 ? `${words[0][0]}. ${words.slice(1).join(" ")}` : name;
}

export const tierFor = (value: number) => TIERS.find(([, min]) => value >= min)?.[0] ?? "common";

function normalizeName(name: string) {
  return String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[.'’]/g, "")
    .replace(/\s+(jr|sr|ii|iii|iv)$/i, "").replace(/\s+/g, " ").toLowerCase().trim();
}

// Fantrax and The Show sometimes disagree on first names ("Jake Latz" vs "Jacob Latz").
const NICKNAMES = [
  ["jake", "jacob"], ["mike", "michael"], ["matt", "matthew"], ["nick", "nicholas"], ["alex", "alexander"],
  ["josh", "joshua"], ["zach", "zachary"], ["chris", "christopher"], ["dan", "daniel"], ["danny", "daniel"],
  ["joe", "joseph"], ["tom", "thomas"], ["will", "william"], ["rob", "robert"], ["sam", "samuel"],
  ["ben", "benjamin"], ["tony", "anthony"], ["andy", "andrew"], ["drew", "andrew"], ["greg", "gregory"],
  ["jon", "jonathan"], ["jeff", "jeffrey"], ["ken", "kenneth"], ["cam", "cameron"], ["ed", "edward"],
  ["eddie", "edward"], ["steve", "steven"], ["dave", "david"], ["jim", "james"], ["pat", "patrick"]
];

// The normalized name, then the same name with each other form of the first name.
function nameVariants(key: string) {
  const [first, ...rest] = key.split(" ");
  const others = NICKNAMES.flatMap(([short, full]) => first === short ? [full] : first === full ? [short] : []);
  return [key, ...others.map(name => [name, ...rest].join(" "))];
}

// The Show rating for a roster player, or null when the player isn't in the game.
function ratingFor(player: RosterPlayer, show?: ShowRatings) {
  const ratings = show?.ratings || {};
  // Fantrax splits two-way players into "Name-P" and "Name-H"; The Show has one card.
  const key = nameVariants(normalizeName(player[2].replace(/-[PH]$/, ""))).find(name => ratings[name] != null);
  const entry = key ? ratings[key] : undefined;
  if (entry == null || (Array.isArray(entry) && !entry.length)) return null;
  if (!Array.isArray(entry)) return entry;
  const team = TEAM_ALIASES[player[3]] || player[3];
  return (entry.find(([cardTeam]) => cardTeam === team) || entry.reduce((best, item) => item[1] > best[1] ? item : best))[1];
}

// Fantrax drops accents and apostrophes ("Acuna", "OBrien"); use The Show's spelling when it has one.
function withProperNames(players: RosterPlayer[], show?: ShowRatings): RosterPlayer[] {
  const names = show?.names || {};
  return players.map(player => {
    const proper = names[normalizeName(player[2])];
    return proper ? [player[0], player[1], proper, player[3], player[4], player[5], player[6]] : player;
  });
}

const isPitcherSlot = (player: RosterPlayer) => ["SP", "RP", "P"].includes(player[0]);
// A P slot can hold a starter or a reliever: starters (position SP) go in the rotation.
const isStarter = (player: RosterPlayer) => player[0] === "SP" || (player[0] === "P" && player[4] === "SP");
const isReliever = (player: RosterPlayer) => player[0] === "RP" || (player[0] === "P" && player[4] !== "SP");

// Average The Show rating of a team's active and bench players (not IL or minors): overall, hitters, pitchers.
function teamRating(players: RosterPlayer[], show?: ShowRatings) {
  const counted = players.filter(p => p[1] === "ACTIVE" || p[1] === "RESERVE");
  const average = (list: RosterPlayer[]) => {
    const values = list.map(player => ratingFor(player, show)).filter(value => value !== null);
    return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
  };
  return { overall: average(counted), hitting: average(counted.filter(p => !isPitcherSlot(p))), pitching: average(counted.filter(isPitcherSlot)) };
}

function describePlayer(player: RosterPlayer, show?: ShowRatings) {
  const [slot, status, name, mlbTeam, position, id, asset] = player;
  const numericId = Number(id);
  const mlbId = Number.isSafeInteger(numericId) && numericId > 0 ? numericId : null;
  const rating = ratingFor(player, show);
  const game = show?.game ?? 'MLB The Show';
  const photo = id ? `https://img.mlbstatic.com/mlb-photos/image/upload/d_people:generic:headshot:67:current.png/w_96,q_auto:best/v1/people/${id}/headshot/67/current` : '';
  const initials = name.split(' ').slice(0, 2).map(word => word[0]).join('');
  const where = status === 'ACTIVE' ? `starting at ${slot}` : `${(STATUS[status]?.[1] ?? 'Bench').toLowerCase()} (${slot} slot)`;
  return {
    slot, name, mlbTeam, position, initials, photo, where, mlbId, assetId: asset?.assetId, shortName: shortName(name),
    aria: `${slot}: ${name}, ${mlbTeam}`,
    rating, tier: rating === null ? 'none' : tierFor(rating),
    ratingTitle: rating === null ? 'Not in ' + game : game + ' rating',
  };
}

export type LineupPlayer = ReturnType<typeof describePlayer>;

export function buildLineup(team: string, snapshots: LineupSnapshots) {
  const rosters = snapshots.UTI_ROSTERS?.teams ?? {};
  const show = snapshots.UTI_SHOW_RATINGS;
  const roster = withProperNames(rosters[team] ?? [], show);
  const cards = new Map(roster.map(player => [player, describePlayer(player, show)]));
  const active = roster.filter(player => player[1] === 'ACTIVE');
  const fieldSlots: { player: LineupPlayer; x: number; y: number; bullpen: boolean }[] = [];
  const used: Record<string, number> = {};
  const addChip = (player: RosterPlayer, point: Point | undefined, bullpen = false) => {
    if (point) fieldSlots.push({ player: cards.get(player)!, x: point[0], y: point[1], bullpen });
  };
  for (const player of active) {
    const slot = player[0];
    if (!FIELD_SPOTS[slot]) continue;
    const index = used[slot] = (used[slot] ?? -1) + 1;
    addChip(player, FIELD_SPOTS[slot][index]);
  }
  const relievers = active.filter(isReliever);
  const bullpen = relievers.length <= 2 ? PEN_SPOTS_FEW : PEN_SPOTS;
  relievers.forEach((player, index) => addChip(player, bullpen[index], true));

  const sides = [
    { label: 'Flex', left: true, players: active.filter(player => ['CI', 'MI', 'UT'].includes(player[0])).map(player => cards.get(player)!) },
    { label: 'Rotation', left: false, players: active.filter(isStarter).map(player => cards.get(player)!) },
  ].filter(side => side.players.length);
  const benched = roster.filter(player => player[1] !== 'ACTIVE');
  const isPitcher = (player: RosterPlayer) => player[6]
    ? player[6].role === 'PITCHER'
    : ['SP', 'RP', 'P'].includes(player[4]) || isPitcherSlot(player);
  const bench = [
    { label: 'Position players', players: benched.filter(p => p[1] === 'RESERVE' && !isPitcher(p)) },
    { label: 'Pitchers', players: benched.filter(p => p[1] === 'RESERVE' && isPitcher(p)) },
    { label: 'IL', players: benched.filter(p => p[1] === 'INJURED_RESERVE') },
    { label: 'Minors', players: benched.filter(p => !['RESERVE', 'INJURED_RESERVE'].includes(p[1])) },
  ].filter(group => group.players.length).map(group => ({
    label: group.label,
    players: group.players.map(player => cards.get(player)!).sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.name.localeCompare(b.name)),
  }));
  const ratings = Object.entries(rosters).map(([name, players]) => ({ name, ...teamRating(players, show) }));
  const mine = ratings.find(row => row.name === team);
  const overall = mine?.overall;
  const rating = overall == null ? null : {
    tier: tierFor(overall),
    overall: Math.round(overall),
    hitting: Math.round(mine?.hitting ?? 0),
    pitching: Math.round(mine?.pitching ?? 0),
    rank: ordinal(ratings.filter(row => (row.overall ?? 0) > overall).length + 1),
    total: ratings.length,
  };
  return { fieldSlots, sides, bench, rating, benchCount: benched.length, playerCount: roster.length, game: show?.game ?? 'MLB The Show' };
}
