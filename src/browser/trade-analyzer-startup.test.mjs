import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('team dropdowns populate even when the data service fails to load', async () => {
  const script = readFileSync(new URL('./trade-analyzer.mjs', import.meta.url), 'utf8');
  const nodes = new Map();
  const document = { getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, { innerHTML: '', hidden: true, value: '' });
    return nodes.get(id);
  } };
  let requestedMode;
  const load = async mode => {
    requestedMode = mode;
    throw new Error('Simulated data loading failure');
  };
  const run = new Function('document', 'window', 'load', 'console',
    script.replace(/export \{ init \};\s*$/, 'return init(load);'));
  await run(document, { FANTASY_OWNERS: {} }, load, { error() {} });
  for (const id of ['sideATeamSelect', 'sideBTeamSelect']) {
    assert.equal((nodes.get(id).innerHTML.match(/<option /g) || []).length, 10);
    assert.match(nodes.get(id).innerHTML, /Gunnarrhea/);
  }
  assert.equal(nodes.get('sideATeamSelect').value, 'Gunnarrhea');
  assert.equal(nodes.get('sideBTeamSelect').value, 'Dixon Cider');
  assert.equal(requestedMode, 'dynasty');
  assert.equal(nodes.get('loadError').hidden, false);
  assert.match(nodes.get('loadError').innerHTML, /Simulated data loading failure/);
});
