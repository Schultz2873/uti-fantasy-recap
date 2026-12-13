import '@angular/compiler';
import { DOCUMENT } from '@angular/common';
import { HttpBackend, HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { createEnvironmentInjector } from '@angular/core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import ts from 'typescript';
import { Subject } from 'rxjs';
import { battingRates, MLB_SEASONS, pitchingInnings, pitchingRates, playerHistory, playerStats, sharePlayerStats } from './team-player-stats.ts';

const serviceFiles = [
  new URL('../../shared/league-api/league-api.ts', import.meta.url).href,
  new URL('./team-roster-source.ts', import.meta.url).href,
];
const lineupModule = new URL('./team-lineup-data.ts', import.meta.url).href;
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((serviceFiles.includes(context.parentURL) || context.parentURL === lineupModule) && specifier.startsWith('.')) {
      return nextResolve(specifier + '.ts', context);
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!serviceFiles.includes(url)) return nextLoad(url, context);
    const { outputText } = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, experimentalDecorators: true },
    });
    return { format: 'module', source: outputText, shortCircuit: true };
  },
});
const { LEAGUE_API_CONFIG, LeagueApi } = await import(serviceFiles[0]);
const { TeamRosterSource } = await import(serviceFiles[1]);
const { buildLineup } = await import(lineupModule);
hook.deregister();

const league = { id: 'league', slug: 'uti', displayName: 'UTI' };
const season = { id: 'season', leagueId: league.id, year: 2027 };
const team = { id: 'team', seasonId: season.id, season: season.year, displayName: 'BTA Boyz' };
const staticRosters = { teams: { 'BTA Boyz': [['OF', 'ACTIVE', 'Static Player', 'CHC', 'OF']] } };
const showRatings = { ratings: { 'shohei ohtani': 99 } };
const entry = {
  playerId: 'shohei', assetId: 'pitcher', role: 'PITCHER', fantraxPlayerIds: [],
  mlbId: 660271, name: 'Shohei Ohtani-P', slot: 'P', status: 'RESERVE',
  mlbTeam: 'LAD', position: 'SP', displayOrder: 2,
};
const hitter = {
  ...entry, assetId: 'hitter', role: 'HITTER', name: 'Shohei Ohtani-H',
  position: 'UT', slot: 'UT', status: 'ACTIVE', fantraxPlayerIds: ['verified-hitter'], displayOrder: 1,
};

function fixture(t, config = {}) {
  const injector = createEnvironmentInjector([
    provideHttpClientTesting(),
    { provide: HttpClient, useFactory: backend => new HttpClient(backend), deps: [HttpBackend] },
    LeagueApi,
    TeamRosterSource,
    { provide: DOCUMENT, useValue: { defaultView: { UTI_ROSTERS: staticRosters, UTI_SHOW_RATINGS: showRatings } } },
    { provide: LEAGUE_API_CONFIG, useValue: {
      source: 'api', baseUrl: '/pilot/v1/', league: 'uti', rosterSeason: 2027, staticFallback: true, ...config,
    } },
  ], null);
  const http = injector.get(HttpTestingController);
  t.after(() => {
    http.verify();
    injector.destroy();
  });
  return { http, api: injector.get(LeagueApi), source: injector.get(TeamRosterSource) };
}

function respond(http, path, body, options) {
  http.expectOne({ method: 'GET', url: '/pilot/v1' + path }).flush(body, options);
}

test('loads one league snapshot, deduplicates requests and maps two-way assets into the lineup', async t => {
  const { http, api, source } = fixture(t);
  const lineup = source.load();
  const rosterRequest = api.seasonRosters();
  assert.equal(api.seasonRosters(), rosterRequest);
  respond(http, '/leagues', [league]);
  respond(http, '/seasons?league=uti&season=2027', [{ ...season, leagueId: 'other' }, season]);
  await Promise.resolve();
  respond(http, '/teams?league=uti&season=2027', [{ ...team, id: 'wrong-year', season: 2026 }, team]);
  await Promise.resolve();
  respond(http, '/teams/team/roster?season=2027', {
    teamId: team.id, season: 2027, snapshotId: 'snapshot', observedOn: '2026-12-08', entries: [entry, hitter],
  });
  const result = await lineup;
  assert.equal(result.source, 'api');
  assert.match(result.notice, /2027.*2026-12-08/);
  const players = result.snapshots.UTI_ROSTERS.teams[team.displayName];
  assert.deepEqual(players.map(player => player[6].assetId), ['hitter', 'pitcher']);
  assert.deepEqual(players.map(player => player[6].fantraxPlayerIds), [['verified-hitter'], []]);
  const display = buildLineup(team.displayName, result.snapshots);
  assert.equal(display.playerCount, 2);
  assert.equal(display.sides[0].players[0].assetId, 'hitter');
  assert.equal(display.sides[0].players[0].mlbId, 660271);
  assert.equal(display.bench[0].players[0].assetId, 'pitcher');
  assert.equal(display.bench[0].players[0].mlbId, 660271);
  assert.equal(display.bench[0].label, 'Pitchers');
  assert.match(display.bench[0].players[0].photo, /660271/);
});

test('keeps a missing season distinct from a backend failure', async t => {
  const { http, source } = fixture(t, { rosterSeason: 2026 });
  const result = source.load();
  respond(http, '/leagues', [league]);
  respond(http, '/seasons?league=uti&season=2026', [season]);
  assert.deepEqual(await result, { source: 'empty', notice: 'No teams are available from the roster API for 2026.' });
});

test('labels the static fallback and allows a failed HTTP request to be retried', async t => {
  t.mock.method(console, 'error', () => {});
  const { http, source } = fixture(t);
  const result = source.load();
  const seasons = http.expectOne('/pilot/v1/seasons?league=uti&season=2027');
  respond(http, '/leagues', {}, { status: 503, statusText: 'Unavailable' });
  assert.equal(seasons.cancelled, true);
  const fallback = await result;
  assert.equal(fallback.source, 'fallback');
  assert.equal(fallback.snapshots.UTI_ROSTERS, staticRosters);
  assert.match(fallback.notice, /API unavailable/);
  const retry = source.load();
  respond(http, '/leagues', [league]);
  respond(http, '/seasons?league=uti&season=2027', []);
  assert.equal((await retry).source, 'empty');
});

test('reports a failed request when fallback is disabled', async t => {
  t.mock.method(console, 'error', () => {});
  const { http, source } = fixture(t, { staticFallback: false });
  const result = source.load();
  const seasons = http.expectOne('/pilot/v1/seasons?league=uti&season=2027');
  http.expectOne('/pilot/v1/leagues').error(new Event('error'));
  assert.equal(seasons.cancelled, true);
  assert.equal((await result).source, 'error');
});

test('static mode serves the roster without an HTTP request', async t => {
  const { source } = fixture(t, { source: 'static' });
  const result = await source.load();
  assert.equal(result.source, 'static');
  assert.equal(result.snapshots.UTI_ROSTERS, staticRosters);
});


test('MLB statistics retain independent loading, empty and error states and cancel outdated requests', t => {
  const { api, http } = fixture(t);
  assert.deepEqual(MLB_SEASONS, [2026, 2025, 2024, 2023]);
  const requests = new Subject();
  const states = [];
  const subscription = playerStats(requests, api).subscribe(state => states.push(state));
  t.after(() => subscription.unsubscribe());

  requests.next({ mlbId: null, season: 2026 });
  assert.equal(states.at(-1), null);
  http.expectNone(request => request.url.includes('player-stats'));

  requests.next({ mlbId: 660271, season: 2026 });
  const oldBatting = http.expectOne('/pilot/v1/player-stats/batting?season=2026&mlbId=660271&size=1');
  const oldPitching = http.expectOne('/pilot/v1/player-stats/pitching?season=2026&mlbId=660271&size=1');
  assert.equal(states.at(-1).batting.status, 'loading');
  assert.equal(states.at(-1).pitching.status, 'loading');

  requests.next({ mlbId: 660271, season: 2024 });
  assert.equal(oldBatting.cancelled, true);
  assert.equal(oldPitching.cancelled, true);
  const observation = { id: 'obs-2024', source: 'MLB_STATS_API', observedAt: '2024-12-01T00:00:00Z' };
  respond(http, '/player-stats/batting?season=2024&mlbId=660271&size=1',
    { observation, players: [{ homeRuns: 54, rbi: null, hits: 0 }] });
  assert.deepEqual(states.at(-1).batting, { status: 'ready', observation, totals: { homeRuns: 54, rbi: null, hits: 0 } });
  assert.equal(states.at(-1).pitching.status, 'loading');
  respond(http, '/player-stats/pitching?season=2024&mlbId=660271&size=1', { players: [] });
  assert.equal(states.at(-1).pitching.status, 'empty');

  requests.next({ mlbId: 660271, season: 2025 });
  const stale = http.expectOne('/pilot/v1/player-stats/batting?season=2025&mlbId=660271&size=1');
  const stalePitching = http.expectOne('/pilot/v1/player-stats/pitching?season=2025&mlbId=660271&size=1');
  requests.next({ mlbId: 123456, season: 2025 });
  assert.equal(stale.cancelled, true);
  assert.equal(stalePitching.cancelled, true);
  respond(http, '/player-stats/batting?season=2025&mlbId=123456&size=1', {}, { status: 503, statusText: 'Unavailable' });
  respond(http, '/player-stats/pitching?season=2025&mlbId=123456&size=1',
    { players: [{ outs: 257, strikeOuts: null, earnedRuns: 0 }] });
  assert.equal(states.at(-1).batting.status, 'error');
  assert.deepEqual(states.at(-1).pitching, {
    status: 'ready', observation: null, totals: { outs: 257, strikeOuts: null, earnedRuns: 0 },
  });
  assert.equal(states.at(-1).request.mlbId, 123456);
});

test('formats pitching outs as baseball innings and preserves null and zero', () => {
  assert.equal(pitchingInnings(396), '132.0');
  assert.equal(pitchingInnings(141), '47.0');
  assert.equal(pitchingInnings(257), '85.2');
  assert.equal(pitchingInnings(0), '0.0');
  assert.equal(pitchingInnings(null), null);
});

test('derived MLB rates preserve real zeroes and require all inputs and a positive workload', () => {
  const batting = { hits: 175, atBats: 636, totalBases: 355, stolenBases: 20, caughtStealing: 6 };
  const pitching = { earnedRuns: 17, outs: 257, baseOnBalls: 26, hits: 55 };
  assert.deepEqual(battingRates(batting), { average: '.275', slugging: '.558', netStolenBases: 14 });
  assert.deepEqual(pitchingRates(pitching), { era: '1.79', whip: '0.95' });
  assert.deepEqual(battingRates({ ...batting, atBats: 0, caughtStealing: null }), {
    average: null, slugging: null, netStolenBases: null,
  });
  assert.deepEqual(battingRates({ hits: 0, atBats: 1, totalBases: null, stolenBases: 0, caughtStealing: 1 }), {
    average: '.000', slugging: null, netStolenBases: -1,
  });
  assert.deepEqual(pitchingRates({ ...pitching, outs: 0 }), { era: null, whip: null });
  assert.deepEqual(pitchingRates({ ...pitching, earnedRuns: 0, hits: null }), { era: '0.00', whip: null });
});

test('optional history shares the visible season and cancels unfinished season requests when closed', t => {
  const { api, http } = fixture(t);
  const shared = sharePlayerStats(api);
  const selection = new Subject();
  const comparison = new Subject();
  const states = [];
  const detailSubscription = playerStats(selection, shared).subscribe();
  const historySubscription = playerHistory(comparison, shared).subscribe(state => states.push(state));
  t.after(() => { detailSubscription.unsubscribe(); historySubscription.unsubscribe(); });

  selection.next({ mlbId: 660271, season: 2026 });
  comparison.next(null);
  assert.equal(states.at(-1), null);
  const url = (group, season) => `/pilot/v1/player-stats/${group}?season=${season}&mlbId=660271&size=1`;
  http.expectNone(url('pitching', 2024));
  respond(http, url('batting', 2026).replace('/pilot/v1', ''), { players: [{ homeRuns: 30 }] });

  comparison.next({ mlbId: 660271 });
  http.expectNone(url('batting', 2026));
  const currentPitching = http.expectOne(url('pitching', 2026));
  const missing = http.expectOne(url('pitching', 2024));
  missing.flush({ players: [] });
  assert.deepEqual(states.at(-1).rows.map(row => row.season), MLB_SEASONS);
  assert.equal(states.at(-1).rows[0].batting.totals.homeRuns, 30);
  assert.equal(states.at(-1).rows.find(row => row.season === 2024).pitching.status, 'empty');
  const pending = http.match(request => request.url.includes('player-stats'));
  assert.equal(pending.length, 5);
  comparison.next(null);
  assert.equal(states.at(-1), null);
  assert.equal(currentPitching.cancelled, false);
  assert.ok(pending.every(request => request.cancelled));
  currentPitching.flush({ players: [{ outs: 257 }] });
});
