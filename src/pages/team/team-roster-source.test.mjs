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
import { buildLineup } from './team-lineup-data.ts';

const serviceFiles = [
  new URL('../../shared/league-api/league-api.ts', import.meta.url).href,
  new URL('./team-roster-source.ts', import.meta.url).href,
];
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (serviceFiles.includes(context.parentURL) && specifier.startsWith('.')) {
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
