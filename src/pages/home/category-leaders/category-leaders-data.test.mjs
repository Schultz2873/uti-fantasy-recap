import '@angular/compiler';
import { DOCUMENT } from '@angular/common';
import { createEnvironmentInjector } from '@angular/core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { of, throwError } from 'rxjs';
import ts from 'typescript';
import { categoryOrder } from './leader-rankings.ts';

const service = new URL('./category-leaders-data.ts', import.meta.url).href;
const apiModule = new URL('../../../shared/league-api/league-api.ts', import.meta.url).href;
const files = [service, apiModule];
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    return files.includes(context.parentURL) && specifier.startsWith('.')
      ? nextResolve(specifier + '.ts', context)
      : nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!files.includes(url)) return nextLoad(url, context);
    const { outputText } = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, experimentalDecorators: true },
    });
    return { format: 'module', source: outputText, shortCircuit: true };
  },
});
const { CategoryLeadersData } = await import(service);
const { LeagueApi, LEAGUE_API_CONFIG } = await import(apiModule);
hooks.deregister();

function fixture(t, result, homeCategoryLeaders = true, weekly = {}, onDemandCategoryLeaders = false, liveFantasyPeriodLeaders = false) {
  const calls = [];
  const injector = createEnvironmentInjector([
    CategoryLeadersData,
    { provide: LEAGUE_API_CONFIG, useValue: { homeCategoryLeaders, fantasyPeriodLeaders: true, onDemandCategoryLeaders, liveFantasyPeriodLeaders } },
    { provide: LeagueApi, useValue: { ...weekly, categoryLeaders(season, onDemand) { calls.push(season); return result(season, onDemand); } } },
    { provide: DOCUMENT, useValue: { defaultView: {
      FANTASY_OWNERS: { 'Test Player': 'Static Owner' }, TEAM_LOGOS: { 'Hitting Owner': 'hit.svg', 'Static Owner': 'static.svg' },
    } } },
  ], null);
  t.after(() => injector.destroy());
  return { service: injector.get(CategoryLeadersData), calls };
}

test('Home uses the database observation and role-specific owner without overlaying the static map', async t => {
  const legacy = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected legacy request'); });
  const player = { id: 660271, name: 'Test Player', mlbClubId: 133, mlbClubAbbreviation: 'OAK' };
  const { service, calls } = fixture(t, season => of({
    season, observation: { id: 'obs-1', source: 'MLB_STATS_API', observedAt: '2026-12-01T00:00:00Z' }, leaders: categoryOrder.map(({ label, group }) => {
      if (label === 'HR') return { label, group, value: 30, players: [{ ...player, owner: 'Hitting Owner' }] };
      if (label === 'K') return { label, group, value: 95, players: [{ ...player, owner: null }] };
      return { label, group, value: 'N/A', players: [] };
    }),
  }));
  const leaders = await service.load(new AbortController().signal);
  const batting = leaders.find(item => item.label === 'HR');
  const pitching = leaders.find(item => item.label === 'K');
  assert.deepEqual(calls, [service.season]);
  assert.equal(legacy.mock.callCount(), 0);
  assert.equal(batting.players[0].team, 'ATH');
  assert.equal(batting.players[0].ownerLogo, 'hit.svg');
  assert.match(batting.players[0].photo, /people\/660271\/headshot/);
  assert.equal(pitching.players[0].owner, '');
});

test('2022 standings-only season does not request database or legacy MLB leaders', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2023, 2, 31) });
  const legacy = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected legacy request'); });
  const { service, calls } = fixture(t, () => { throw Error('unexpected database request'); });
  assert.equal(service.season, 2022);
  assert.deepEqual(await service.load(new AbortController().signal), []);
  assert.deepEqual(calls, []);
  assert.equal(legacy.mock.callCount(), 0);
});

test('Home falls back to the complete legacy source when the API is unavailable, incomplete or disabled', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async url => {
    requests.push(url);
    return new Response(JSON.stringify({ stats: [{ splits: url.searchParams.get('group') === 'hitting'
      ? [{ player: { id: 1, fullName: 'Test Player' }, stat: { homeRuns: 11 } }]
      : [] }] }));
  });
  for (const [enabled, result] of [
    [true, () => throwError(() => Error('service unavailable'))],
    [true, season => of({ season, observation: null, leaders: [] })],
    [true, season => of({
      season, observation: { id: 'obs-1', source: 'MLB_STATS_API', observedAt: '2026-12-01T00:00:00Z' }, leaders: [
        { label: 'HR', group: 'hitting', value: 99, players: [{ id: 1, name: 'Partial result' }] },
      ],
    })],
    [false, () => { throw Error('disabled API was called'); }],
  ]) {
    const { service, calls } = fixture(t, result, enabled);
    const leaders = await service.load(new AbortController().signal);
    const hr = leaders.find(leader => leader.label === 'HR');
    assert.equal(hr.value, 11);
    assert.equal(hr.players[0].ownerLogo, 'static.svg');
    assert.equal(calls.length, enabled ? 1 : 0);
  }
  assert.equal(requests.length, 8);
  assert.ok(requests.every(url => url.hostname === 'statsapi.mlb.com'));
});

test('Fantasy Week uses its own schedule and never falls back to season totals', async t => {
  const legacy = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected legacy request'); });
  const { service, calls } = fixture(t, () => { throw Error('unexpected season request'); }, true, {
    fantasyPeriods: season => of({ season, periods: season === 2026 ? [{ number: 1 }] : [] }),
    fantasyPeriodLeaders: (season, period) => period === 1
      ? of({ season, period: { number: 1 }, currentRoster: null, leaders: [] })
      : throwError(() => Error('week API unavailable')),
  });
  const { signal } = new AbortController();
  assert.deepEqual(await service.schedule(2025, signal), []);
  assert.deepEqual(await service.schedule(2026, signal), [{ number: 1 }]);
  assert.deepEqual(await service.loadPeriod(2026, 1, signal), { leaders: [], currentRoster: null, freshness: null, period: { number: 1 } });
  await assert.rejects(service.loadPeriod(2026, 2, signal), /week API unavailable/);
  assert.deepEqual(calls, []);
  assert.equal(legacy.mock.callCount(), 0);
});

test('the opted-in current season revalidates through Spring Boot and keeps browser MLB fallback out of that path', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-05-01T12:00:00Z') });
  const legacy = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected browser MLB request'); });
  const calls = [];
  const observation = { id: 'current', source: 'MLB_STATS_API', observedAt: '2026-05-01T11:58:00Z' };
  const { service } = fixture(t, (season, onDemand) => {
    calls.push([season, onDemand]);
    if (calls.length === 3) return throwError(() => Error('spring unavailable'));
    return of({ season, observation, freshness: { mode: 'on-demand', checkedAt: observation.observedAt, stale: false },
      leaders: categoryOrder.map(({ label, group }) => ({ label, group, value: 'N/A', players: [] })) });
  }, true, {}, true);
  const signal = new AbortController().signal;
  assert.equal((await service.loadSeason(signal, 2026)).freshness.mode, 'on-demand');
  assert.equal((await service.loadSeason(signal, 2025)).freshness, null);
  await assert.rejects(service.loadSeason(signal, 2026), /spring unavailable/);
  assert.deepEqual(calls, [[2026, true], [2025, false], [2026, true]]);
  assert.equal(legacy.mock.callCount(), 0);
});

test('only an opted-in active scoring interval requests the overlay and keeps stale metadata', async t => {
  const period = { number: 1, startsAt: '2026-03-26T00:05:00Z', endsAt: '2026-04-06T20:10:00Z' };
  const requests = [];
  const freshness = { mode: 'provisional', checkedAt: period.startsAt, stale: true };
  const api = { fantasyPeriodLeaders: (season, number, onDemand) => {
    requests.push(onDemand);
    return of({ season, period, currentRoster: null, freshness, leaders: [] });
  } };
  const { service } = fixture(t, () => undefined, true, api, false, true);
  const disabled = fixture(t, () => undefined, true, api).service;
  assert.equal(disabled.usesLiveWeek(period, Date.parse(period.startsAt)), false);
  assert.equal(service.usesLiveWeek(period, Date.parse(period.endsAt)), false);
  const active = service.usesLiveWeek(period, Date.parse(period.startsAt));
  assert.equal(active, true);
  const response = await service.loadPeriod(2026, 1, new AbortController().signal, active);
  assert.deepEqual(response.freshness, freshness);
  assert.deepEqual(requests, [true]);
});
