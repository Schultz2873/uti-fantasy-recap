import type { SeasonRosters } from '../../shared/league-api/league-api';
import type { Player, Ranking } from './trade-analyzer-data';

export interface ExpertRank { name: string; rank: number; position: string; team: string }

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\s+(jr\.?|sr\.?|ii|iii|iv)$/i, '').replace(/[^a-z0-9]/gi, '').toLowerCase();

function roleOf(player: Player) {
  switch (player.categoryType) {
    case 'hitter': return 'HITTER';
    case 'starter': case 'reliever': return 'PITCHER';
    default: return undefined;
  }
}

export function databaseRoster(source: SeasonRosters, catalog: Player[], rankings: Ranking[], experts: ExpertRank[] = []) {
  const { season, teams, rosters } = source;
  if (!season || !teams.length || !rosters.some(r => r.entries.length)) {
    return { teams: [], players: [], source: 'Database roster is empty.', snapshotId: null };
  }
  const { snapshotId, observedOn } = rosters[0];
  const invalid = () => new Error('Incomplete or inconsistent roster snapshot.');
  if (!uuid.test(snapshotId) || !observedOn || teams.length !== 10 || rosters.length !== teams.length ||
      new Set(teams.map(t => t.id)).size !== teams.length) throw invalid();

  const players: Player[] = [];
  const selected = new Set<string>();
  const linked = new Set<Player>();
  const rosterNames = new Set<string>();
  const rosterRoles = new Set<string>();
  const teamsById = new Map(teams.map(team => [team.id, team]));
  for (const roster of rosters) {
    const team = teamsById.get(roster.teamId);
    if (!team || !uuid.test(team.id) || team.seasonId !== season.id || team.season !== season.year ||
        roster.season !== season.year || roster.snapshotId !== snapshotId || roster.observedOn !== observedOn ||
        !roster.entries.length) throw invalid();
    teamsById.delete(team.id);
    for (const entry of roster.entries) {
      const { playerId, assetId, role, mlbId, name } = entry;
      if (!uuid.test(assetId) || !uuid.test(playerId) || selected.has(assetId) ||
          !['PITCHER', 'HITTER'].includes(role)) throw invalid();
      selected.add(assetId);
      rosterNames.add(normalize(name));
      if (mlbId != null) rosterRoles.add(mlbId + role);

      const link = mlbId == null ? undefined : catalogLinks[mlbId];
      const candidates = mlbId == null ? [] : catalog.filter(p => roleOf(p) === role &&
        (p.mlbId === mlbId || (p.mlbId == null && link && p.id === link[0] && p.name === link[1])));
      const match = candidates.length === 1 ? candidates[0] : undefined;
      if (match && linked.has(match)) throw invalid();
      if (match) linked.add(match);

      // Elmer's legacy name match points to a catcher. The reviewed pitcher
      // can use the expert rank alone, never the catcher's category profile.
      const rankOnly = !match && mlbId === 695684 && role === 'PITCHER'
        ? experts.filter(row => normalize(row.name) === normalize(name) &&
          row.team === entry.mlbTeam && /^(P|SP|RP)$/.test(row.position)) : [];

      const prospect = mlbId == null ? undefined : prospectNames[mlbId];
      const ranks = prospect ? rankings.filter(row => normalize(row.player) === normalize(prospect)
        && (role === 'PITCHER') === /^(LHP|RHP|P)$/.test(row.position ?? '')
        && Number.isInteger(row.rank) && row.rank >= 1 && row.rank <= 100) : [];
      players.push({
        ...match, ...(rankOnly.length === 1 ? { dynastyRank: rankOnly[0].rank } : {}),
        name, assetId, playerId, role, mlbId, snapshotId,
        teamId: team.id, fantasyTeam: team.displayName, mlbTeam: entry.mlbTeam,
        dropEligible: entry.dropEligible, minorEligible: entry.minorEligible, ilEligible: entry.ilEligible,
        rosterStatus: entry.status, rosterPosition: entry.position, fantraxPlayerIds: entry.fantraxPlayerIds ?? [],
        positions: match?.positions ?? [entry.position || entry.slot],
        prospectRank: ranks.length === 1 ? ranks[0].rank : null,
        identityMatch: match ? match.mlbId != null ? 'mlb' : 'reviewed' :
          rankOnly.length === 1 ? 'rank-only' : candidates.length ? 'ambiguous' : 'unmatched',
      });
    }
  }

  // Keep the legacy replacement pool separate from selectable assets. Even an
  // unresolved name collision excludes a possible roster member from the pool.
  const available = catalog.filter(p => !linked.has(p) &&
    !(p.mlbId != null && rosterRoles.has(p.mlbId + String(roleOf(p)))) &&
    ![p.name, ...(p.aliases ?? [])].some(n => rosterNames.has(normalize(n))));
  return {
    teams: teams.map(t => ({ id: t.id, name: t.displayName })),
    players: [...players, ...available.map(p => ({ ...p, fantasyTeam: 'Free Agent' }))],
    source: 'Database rosters · ' + season.year + ' · Observed ' + observedOn,
    snapshotId,
  };
}

// Reviewed December 15 roster links for catalog records lacking MLB IDs.
// Indexed by verified MLB ID. Require both local ID and unchanged name, plus role.
// Never regenerate these from name similarity or use them to establish ownership.
export const catalogLinks: Record<number, readonly [number, string]> = {
  // The newer FantraxHQ organization and position corroborate these moves.
  701388: [210, "Jurrangelo Cijntje"],
  804817: [232, "Kyson Witherspoon"],
  814307: [408, "Zyhir Hope"],
  571510: [264, "Matthew Boyd"],
  605397: [190, "Joe Musgrove"],
  672012: [380, "Tyler Black"],
  679885: [640, "Justin Martinez"],
  689672: [104, "Drew Thorpe"],
  691181: [117, "Emmanuel Rodriguez"],
  692225: [223, "Kristian Campbell"],
  693311: [371, "Tink Hence"],
  694393: [178, "Jaxon Wiggins"],
  694410: [249, "LuJames Groover"],
  695491: [434, "Joshua Baez"],
  696146: [149, "Hagen Smith"],
  701364: [173, "Jamie Arnold"],
  701527: [279, "Mike Sirota"],
  701785: [214, "Kaelen Culpepper"],
  702281: [324, "Robby Snelling"],
  702518: [184, "Jett Williams"],
  703155: [235, "Lazaro Montes"],
  703186: [175, "Jarlin Susana"],
  800522: [204, "Josue Briceno"],
  800543: [205, "Josue De Paula"],
  800611: [294, "Noble Meyer"],
  801739: [62, "Carlos Lagrange"],
  804109: [8, "Aiva Arquette"],
  805795: [7, "Aidan Miller"],
  805805: [388, "Walker Jenkins"],
  805809: [374, "Travis Sykora"],
  806146: [140, "George Lombard Jr."],
  806252: [315, "Ralphy Velazquez"],
  806258: [370, "Thomas White"],
  806956: [122, "Ethan Salas"],
  806957: [13, "Alfredo Duno"],
  806964: [341, "Sebastian Walcott"],
  807284: [58, "Cam Caminiti"],
  808234: [109, "Eduardo Quintero"],
  808265: [130, "Franklin Arias"],
  809707: [71, "Charlie Condon"],
  813429: [245, "Lucas Ramirez"],
  815352: [57, "Caleb Bonemer"],
  815549: [334, "Ryan Sloan"],
  815787: [121, "Ethan Holliday"],
  815814: [25, "Billy Carlson"],
  815825: [343, "Seth Hernandez"],
  815888: [236, "Leo De Vries"],
  815908: [183, "Jesus Made"],
  816113: [113, "Eli Willits"],
  821270: [247, "Luis Pena"],
  821273: [111, "Edward Florentino"],
  823787: [313, "Rainiel Rodriguez"],
  824604: [237, "Liam Doyle"],
  825582: [285, "Nate George"],
  828244: [224, "Kruz Schoolcraft"],
};

// Reviewed against the Top 100 list by player, position and organization.
// The live list must still contain the player in the right role to count.
export const prospectNames: Record<number, string> = {
  695491: "Joshua Baez",
  701364: "Jamie Arnold",
  701527: "Mike Sirota",
  701785: "Kaelen Culpepper",
  702281: "Robby Snelling",
  703155: "Lazaro Montes",
  703186: "Jarlin Susana",
  800522: "Josue Briceno",
  800543: "Josue De Paula",
  804109: "Aiva Arquette",
  805795: "Aidan Miller",
  805805: "Walker Jenkins",
  805809: "Travis Sykora",
  806252: "Ralphy Velazquez",
  806258: "Thomas White",
  806956: "Ethan Salas",
  806957: "Alfredo Duno",
  806964: "Sebastian Walcott",
  807284: "Cam Caminiti",
  807739: "Kade Anderson",
  808234: "Eduardo Quintero",
  808265: "Franklin Arias",
  809707: "Charlie Condon",
  814307: "Zyhir Hope",
  815352: "Caleb Bonemer",
  815549: "Ryan Sloan",
  815787: "Ethan Holliday",
  815814: "Billy Carlson",
  815825: "Seth Hernandez",
  815888: "Leo De Vries",
  815908: "Jesus Made",
  816113: "Eli Willits",
  821270: "Luis Pena",
  821273: "Edward Florentino",
  823787: "Rainiel Rodriguez",
  824604: "Liam Doyle",
};
