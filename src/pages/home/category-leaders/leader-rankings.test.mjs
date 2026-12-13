import test from 'node:test';
import assert from 'node:assert/strict';
import { rankCategoryLeaders } from './leader-rankings.ts';

function player(id, fullName, stat) {
  return { player: { id, fullName }, team: { id: 112 }, stat };
}

test('season leaders keep featured order, real ties, and playing-time minimums', () => {
  const leaders = rankCategoryLeaders({
    hitting: [
      player(1, 'First', { homeRuns: 20, avg: '.300', atBats: 120, stolenBases: 15, caughtStealing: 3 }),
      player(2, 'Second', { homeRuns: 20, avg: '.450', atBats: 99, stolenBases: 17, caughtStealing: 8 }),
    ],
    pitching: [
      player(3, 'Qualified', { strikeOuts: 50, inningsPitched: '40.0', era: '2.05', saves: 2, holds: 6, blownSaves: 1 }),
      player(4, 'One out short', { strikeOuts: 60, inningsPitched: '39.2', era: '1.03', saves: 6, holds: 0, blownSaves: 2 }),
    ],
  });
  assert.deepEqual(leaders.slice(0, 6).map(leader => leader.label), ['R', 'HR', 'RBI', 'K', 'ERA', 'SV+H']);
  const byCategory = Object.fromEntries(leaders.map(leader => [leader.label, leader]));
  assert.equal(byCategory.HR.value, 20);
  assert.deepEqual(byCategory.HR.players.map(player => player.name), ['First', 'Second']);
  assert.equal(byCategory.AVG.value, '.300');
  assert.equal(byCategory.ERA.value, '2.05');
  assert.equal(byCategory.ERA.players[0].name, 'Qualified');
  assert.equal(byCategory.K.players[0].name, 'One out short');
  assert.equal(byCategory.NSB.value, 12);
  assert.equal(byCategory['SV+H'].value, 7);
  assert.equal(byCategory.HR.players[0].team, 'CHC');
});

test('an empty season reports all categories as unavailable', () => {
  const leaders = rankCategoryLeaders({ hitting: [], pitching: [] });
  assert.equal(leaders.length, 12);
  assert.ok(leaders.every(leader => leader.value === 'N/A' && leader.players.length === 1));
});

test('missing raw inputs cannot become zeroes on the legacy fallback', () => {
  const leaders = rankCategoryLeaders({
    hitting: [player(1, 'Missing counts', { runs: null, stolenBases: 6 }), player(2, 'Real zero', { runs: 0 })],
    pitching: [player(3, 'No holds recorded', { saves: 15, blownSaves: 2 })],
  });
  const byLabel = Object.fromEntries(leaders.map(entry => [entry.label, entry]));
  assert.equal(byLabel.R.value, 0);
  assert.equal(byLabel.R.players[0].id, 2);
  assert.equal(byLabel.NSB.value, 'N/A');
  assert.equal(byLabel['SV+H'].value, 'N/A');
});
