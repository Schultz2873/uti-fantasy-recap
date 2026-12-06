// Title probabilities blend current form with the top 23 dynasty values per roster.
const ROSTER_DEPTH = 23;     // players counted per roster, so deep benches don't inflate a team
const ROSTER_WEIGHT = 0.6;   // share of strength from roster value; the rest is current form
const SPREAD = 8;            // higher = favorites get shorter odds

// Same normalization as normalizeName() in data/players.js.
function normalizeName(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}

// Round like a sportsbook: +280, +1150, +4750.
function americanOdds(probability: number) {
  if (probability >= 0.5) return `-${Math.round(probability / (1 - probability) * 100 / 10) * 10}`;
  const raw = (1 - probability) / probability * 100;
  const step = raw >= 1000 ? 50 : 10;
  return `+${Math.round(raw / step) * step}`;
}

export function titleOdds(owners: Record<string, string>, powerRankings: readonly { team: string; rating: number }[], playerValues: readonly [string, number][]) {
  const ownerByPlayer = new Map(Object.entries(owners || {}).map(([player, team]) => [normalizeName(player), team]));

  const rosters: Record<string, number[]> = {};
  playerValues.forEach(([name, value]) => {
    const team = ownerByPlayer.get(name);
    if (team) (rosters[team] = rosters[team] || []).push(value);
  });

  const rosterValue = (team: string) => (rosters[team] || [])
    .sort((a, b) => b - a)
    .slice(0, ROSTER_DEPTH)
    .reduce((sum, value) => sum + value, 0);

  const teams = powerRankings.map(row => ({ team: row.team, roster: rosterValue(row.team), form: row.rating }));
  const maxRoster = Math.max(...teams.map(t => t.roster), 1);
  const maxForm = Math.max(...teams.map(t => t.form), 0.01);

  const weights = teams.map(t => Math.exp(SPREAD * (ROSTER_WEIGHT * t.roster / maxRoster + (1 - ROSTER_WEIGHT) * t.form / maxForm)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);

  return teams
    .map((t, i) => ({ team: t.team, probability: weights[i] / total, odds: americanOdds(weights[i] / total) }))
    .sort((a, b) => b.probability - a.probability);
}
