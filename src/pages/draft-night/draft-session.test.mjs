import test from 'node:test';
import assert from 'node:assert/strict';
import { newDraftSession, teamTotals, timeLeft, validSession } from './draft-session.ts';

test('existing draft backups retain roster counts, picks, and auction spending', () => {
  const teams = ['Alpha', 'Beta'];
  const session = newDraftSession(teams, {
    alpha: [['SS', 'ACTIVE', 'Rostered'], ['P', 'MINORS', 'Prospect'], ['OF', 'INJURED_RESERVE', 'Injured']],
  });
  session.setup.Alpha.purchases = 1;
  session.events.push(
    { id: 1, type: 'pick', phase: 'minor', team: 'Alpha', player: 'Prospect Pick', price: 0 },
    { id: 2, type: 'pick', phase: 'auction', team: 'Alpha', player: 'Auction Pick', price: 30 },
    { id: 3, type: 'pass', phase: 'minor', team: 'Beta' },
  );
  const restored = JSON.parse(JSON.stringify(session));
  assert.equal(validSession(restored, teams), true);
  assert.deepEqual(teamTotals(restored, 'Alpha'), { minor: 2, active: 2, budget: 170 });
  assert.equal(validSession(restored, ['Alpha', 'Other']), false);
  assert.equal(validSession({ ...restored, events: [null] }, teams), false);
});

test('a running clock follows its saved deadline and stops at zero', () => {
  const timer = { seconds: 120, remaining: 120, ends: 2000 };
  assert.equal(timeLeft(timer, 1100), 1);
  assert.equal(timeLeft(timer, 2001), 0);
  assert.equal(timeLeft({ ...timer, ends: null, remaining: 80 }, 9000), 80);
});
