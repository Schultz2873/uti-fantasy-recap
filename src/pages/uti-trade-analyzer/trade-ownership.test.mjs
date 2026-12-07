import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { players } from '../../../data/players.js';
import { reconcileRosters } from '../../domain/trades/trade-rosters.mjs';
import { rosterAssets } from './trade-analyzer-model.ts';

test('the analyzer roster search excludes players dropped from the current roster', () => {
  const window = {};
  new Function('window', readFileSync(new URL('../../../data/rosters.js', import.meta.url), 'utf8'))(window);
  const reconciled = reconcileRosters(players, window.UTI_ROSTERS);
  const gunnarrhea = rosterAssets(reconciled, 'Gunnarrhea');
  for (const name of ['Spencer Jones', 'Kyle Stowers']) {
    assert.equal(reconciled.find(player => player.name === name)?.fantasyTeam, 'Free Agent');
    assert.ok(!gunnarrhea.some(player => player.name === name));
  }
  assert.equal(gunnarrhea.length, window.UTI_ROSTERS.teams.Gunnarrhea.length);
});
