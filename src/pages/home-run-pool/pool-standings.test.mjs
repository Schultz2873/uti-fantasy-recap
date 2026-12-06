import test from 'node:test';
import assert from 'node:assert/strict';
import { rankPoolTeams } from './pool-standings.ts';

test('totals pool picks, matches accents and punctuation, and sorts ties by fantasy team', () => {
  const teams = [
    { fantasyTeam: 'Zulu', players: ['A.J. Player', 'Missing Player'] },
    { fantasyTeam: 'Alpha', players: ['José Hitter Jr.'] },
    { fantasyTeam: 'Empty' },
  ];
  const splits = [
    { player: { fullName: 'AJ Player' }, team: { name: 'Cubs' }, stat: { homeRuns: '40' } },
    { player: { fullName: 'Jose Hitter Jr' }, team: { name: 'Yankees' }, stat: { homeRuns: 40 } },
  ];
  const result = rankPoolTeams(teams, splits);
  assert.deepEqual(result.map(team => [team.fantasyTeam, team.totalHomeRuns]), [
    ['Alpha', 40], ['Zulu', 40], ['Empty', 0],
  ]);
  assert.deepEqual(result[1].players[1], {
    name: 'Missing Player', mlbTeam: 'Not found', homeRuns: 0, found: false,
  });
});
