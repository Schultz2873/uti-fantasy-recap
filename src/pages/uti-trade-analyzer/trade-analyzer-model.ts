import type { Player } from './trade-analyzer-data';

export const TEAM_NAMES = [
  "Gunnarrhea",
  "BB's Bold Team",
  "Dixon Cider",
  "Goodyear Gila Monsters",
  "John's Super Team",
  "Mactown MacDaddies",
  "Me So Heorny",
  "This Is Mizerable",
  "You Don't Know Bo",
  "BTA Boyz"
];

// Edit these anytime your standings/team needs change.
export const TEAM_NEEDS: Record<string, string[]> = {
  "Gunnarrhea": ["AVG", "NSB", "NS"],
  "BB's Bold Team": ["K", "ERA", "WHIP", "BAA"],
  "Dixon Cider": ["HR", "RBI", "TB", "K"],
  "Goodyear Gila Monsters": ["NS", "ERA", "WHIP"],
  "John's Super Team": ["R", "HR", "TB", "K"],
  "Mactown MacDaddies": ["ERA", "WHIP", "BAA", "K"],
  "Me So Heorny": ["AVG", "BB", "NSB"],
  "This Is Mizerable": ["HR", "RBI", "TB"],
  "You Don't Know Bo": ["R", "AVG", "BB"],
  "BTA Boyz": ["R", "HR", "RBI", "K", "ERA"]
};

// Draft pick values are editable. Values assume a 10-team dynasty league prospect/draft pick market.
const DRAFT_PICK_YEARS = [2027, 2028];
export const DRAFT_PICK_ROUNDS = [
  { round: 1, label: "1st Round Pick", baseValue: 45 },
  { round: 2, label: "2nd Round Pick", baseValue: 28 },
  { round: 3, label: "3rd Round Pick", baseValue: 18 },
  { round: 4, label: "4th Round Pick", baseValue: 10 },
  { round: 5, label: "5th Round Pick", baseValue: 6 }
];

// Bad/older teams get a small value boost because their picks are more likely to be early.
// Tweak these any time the playoff race changes.
const TEAM_PICK_MULTIPLIER: Record<string, number> = {
  "BB's Bold Team": 0.86,
  "Goodyear Gila Monsters": 0.92,
  "Me So Heorny": 0.95,
  "Dixon Cider": 1.00,
  "John's Super Team": 1.00,
  "Mactown MacDaddies": 1.04,
  "This Is Mizerable": 1.08,
  "You Don't Know Bo": 1.10,
  "Gunnarrhea": 1.12,
  "BTA Boyz": 1.18
};

export function normalizeName(value = "") {
  return value
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}

export function formatPositions(player: Player) {
  return Array.isArray(player.positions) ? player.positions.join(", ") : "";
}

export function isDraftPick(asset: Player) {
  return asset?.assetType === "draftPick";
}

export function formatAssetType(asset: Player) {
  if (isDraftPick(asset)) return "Pick";
  const positions = formatPositions(asset);
  return asset.role ? [asset.role === 'HITTER' ? 'Hitter' : 'Pitcher', positions].filter(Boolean).join(' · ') : positions;
}

export interface DraftOrder {
  season: number;
  picks: string[];
  // Only confirmed final holders, one entry per original pick.
  transfers?: {year:number; round:number; original:string; owner:string}[];
}

export function buildDraftPicks(teams = TEAM_NAMES.map(name => ({ id: name, name })), order?: DraftOrder): Player[] {
  const slots = order?.season === 2027 && Array.isArray(order.picks) && order.picks.length === 10 &&
    new Set(order.picks).size === 10 && order.picks.every(name=>teams.some(t=>t.name===name))
    ? order.picks : [];
  return teams.flatMap(({ id, name: original }) => {
    return DRAFT_PICK_YEARS.flatMap(year => DRAFT_PICK_ROUNDS.flatMap(pick => {
      const transfers = order?.transfers?.filter(t=>t.year===year && t.round===pick.round && t.original===original) ?? [];
      const owner = teams.find(t=>t.name===(transfers[0]?.owner ?? original));
      if (!owner || transfers.length > 1) return [];
      const slot = year===2027 ? slots.indexOf(original)+1 : 0;
      const factor = slot ? 1 + 0.10*(11-2*slot)/9 : 1;
      const dynastyValue = order ? Math.round(pick.baseValue*factor*100)/100
        : Math.max(1,Math.round(pick.baseValue*(TEAM_PICK_MULTIPLIER[original] ?? 1)));
      const origin = owner.id===id ? '' : ' via '+original;
      return {
        id: 'pick-'+year+'-'+pick.round+'-'+(id===original ? normalizeName(original) : id),
        originalTeamId:id,
        draftSlot:slot || undefined,
        teamId:owner.id,
        name: year+' '+pick.label+origin,
        mlbTeam: "DRAFT",
        fantasyTeam: owner.name,
        positions: ["PICK"],
        age: "—",
        dynastyValue,
        tier: pick.round === 1 ? "Premium Draft Pick" : "Draft Pick",
        categoryType: "draft pick",
        categoryFit: 0,
        categoryScores: {},
        currentProduction: 0,
        futureUpside: dynastyValue,
        riskPenalty: pick.round === 1 ? 30 : 38,
        riskTier: "draftPick",
        futureTier: "draftPick",
        assetType: "draftPick",
        draftYear: year,
        draftRound: pick.round,
        pickLabel: pick.label
      };
    }));
  });
}

export function formatCategory(category: string) {
  return category === "NS" ? "Net Saves" : category;
}

export function getPlayerKey(player: Player) {
  if (player.assetId) return player.assetId;
  return player?.id ? String(player.id) : normalizeName(player?.name);
}

export function getFairness(sideATotal: number, sideBTotal: number) {
  const difference = Math.round(Math.abs(sideATotal - sideBTotal) * 100) / 100;
  const maxTotal = Math.max(sideATotal, sideBTotal, 1);
  const percentDifference = difference / maxTotal;

  if (percentDifference > 0.22) return { label: "Large value gap", className: "robbery" };
  if (percentDifference > 0.12) return { label: "Clear value gap", className: "clear" };
  if (percentDifference > 0.05) return { label: "Small value gap", className: "slight" };

  return { label: "Similar estimated value", className: "" };
}

export function getTopCategories(player: Player, limit = 3) {
  const scores = player.categoryScores || {};
  return Object.entries(scores)
    .filter(([, score]) => Number(score) > 0)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, limit)
    .map(([category, score]) => ({ category, score }));
}

function getCategoryTotalsForPlayers(players: Player[]) {
  return players.reduce((totals, player) => {
    Object.entries(player.categoryScores || {}).forEach(([category, score]) => {
      totals[category] = (totals[category] || 0) + Number(score || 0);
    });
    return totals;
  }, {} as Record<string, number>);
}

export function getCategoryImpactDiffs(sideA: Player[], sideB: Player[]) {
  // Team A receives the package Team B sends. Team B receives the package Team A sends.
  const teamAReceives = getCategoryTotalsForPlayers(sideB);
  const teamBReceives = getCategoryTotalsForPlayers(sideA);
  const categories = [...new Set([...Object.keys(teamAReceives), ...Object.keys(teamBReceives)])];

  return categories
    .map(category => ({
      category,
      teamA: teamAReceives[category] || 0,
      teamB: teamBReceives[category] || 0,
      diff: (teamAReceives[category] || 0) - (teamBReceives[category] || 0)
    }))
    .filter(item => Math.abs(item.diff) > 0)
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
}

export function getFitScoreForPlayers(players: Player[], teamName: string) {
  const categoryAssets = players.filter(asset => !isDraftPick(asset));
  if (!categoryAssets.length) return 0;

  const needs = TEAM_NEEDS[teamName] || [];
  if (!needs.length) return Math.round(average(categoryAssets.map(player => player.categoryFit || 0)));

  const total = categoryAssets.reduce((sum, player) => {
    const score = needs.reduce((needSum, category) => needSum + Number(player.categoryScores?.[category] || 0), 0) / needs.length;
    return sum + score;
  }, 0);

  return Math.round(total / categoryAssets.length);
}

function average(values: (number | string)[]) {
  const clean = values.map(Number).filter(Number.isFinite);
  if (!clean.length) return 0;
  return clean.reduce((sum, value) => sum + value, 0) / clean.length;
}

export function getGrade(score: number) {
  if (!score) return "—";
  if (score >= 90) return "A+";
  if (score >= 85) return "A";
  if (score >= 80) return "A-";
  if (score >= 75) return "B+";
  if (score >= 70) return "B";
  if (score >= 65) return "B-";
  if (score >= 60) return "C+";
  if (score >= 55) return "C";
  if (score >= 50) return "C-";
  return "D";
}

export function getRiskSummaryForPlayers(players: Player[], isTop100Prospect: (player: Player) => boolean) {
  const nonPickPlayers = players.filter(player => !isDraftPick(player));
  const prospects = nonPickPlayers.filter(player => isTop100Prospect(player)).length;
  const picks = players.filter(isDraftPick).length;

  return {
    risk: Math.round(average(nonPickPlayers.map(player => player.riskPenalty || 0))),
    age: Number(average(nonPickPlayers.map(player => player.age || 0)).toFixed(1)),
    prospects,
    picks
  };
}

export function matchesAsset(player: Player, filter: string, includePickTerms = false) {
  return !filter || normalizeName([
    player.name, player.assetId, player.role, player.fantasyTeam, player.mlbTeam, formatPositions(player),
    player.tier, player.categoryType,
    includePickTerms && isDraftPick(player) ? 'draft pick picks draft capital' : '',
    ...getTopCategories(player).map(item => item.category),
  ].join(' ')).includes(filter);
}

export function rosterAssets(players: Player[], team: string) {
  return players.filter(player => (player.teamId ?? player.fantasyTeam) === team);
}

export function canSelect(player: Player, teamId: string, byKey: ReadonlyMap<string, Player>, selected: string[]) {
  const key = getPlayerKey(player);
  return byKey.get(key) === player && (player.teamId ?? player.fantasyTeam) === teamId && !selected.includes(key);
}
