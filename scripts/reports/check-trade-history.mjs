// Run from the frontend root against the isolated V5 restore. Never follows redirects.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { mkdir, writeFile, unlink } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const port = Number(process.argv[2]);
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
const baseUrl = 'http://127.0.0.1:' + port + '/api/v1';
const moduleFile = 'node_modules/.cache/uti-history-' + process.pid + '.mjs';
const compiled = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    import '@angular/compiler';
    export { createEnvironmentInjector } from '@angular/core';
    export { HttpClient, HttpResponse, HttpErrorResponse } from '@angular/common/http';
    export { from } from 'rxjs';
    export { LeagueApi, LEAGUE_API_CONFIG } from './src/shared/league-api/league-api';
    export { TradeAnalyzerData } from './src/pages/uti-trade-analyzer/trade-analyzer-data';
    export { DOCUMENT } from '@angular/common';
    export { compareHistory } from './src/pages/uti-trade-analyzer/trade-history';
  ` },
  tsconfigRaw:{compilerOptions:{experimentalDecorators:true}}, target:"node22", write:false, bundle:true, platform:'node', format:'esm', packages:'external',
});
await mkdir('node_modules/.cache',{recursive:true});
await writeFile(moduleFile,compiled.outputFiles[0].contents,{flag:'wx'});
const lib = await import(pathToFileURL(moduleFile).href).finally(()=>unlink(moduleFile));
let calls=0;
const client = new lib.HttpClient({
  handle(req) {
    assert.ok(req.urlWithParams.startsWith(baseUrl+'/'));
    assert.equal(req.method,'GET');
    if (req.url.endsWith('/trade-analysis/history')) calls++;
    return lib.from(fetch(req.urlWithParams,{redirect:'error'}).then(async response=>{
      if (!response.ok) throw new lib.HttpErrorResponse({status:response.status});
      return new lib.HttpResponse({body:await response.json()});
    }));
  },
});
const injector = lib.createEnvironmentInjector([lib.LeagueApi,lib.TradeAnalyzerData,
  {provide:lib.DOCUMENT,useValue:{}}, {provide:lib.HttpClient,useValue:client},
  {provide:lib.LEAGUE_API_CONFIG,useValue:{source:'api',baseUrl,league:'uti',rosterSeason:2027,
    tradeRoster:true,tradeHistory:true}}]);
const api = injector.get(lib.LeagueApi);
const adapter = injector.get(lib.TradeAnalyzerData);
const {rosters}=await api.seasonRosters();
assert.equal(rosters.length,10);
assert.equal(calls,0);
const snapshotId=rosters[0].snapshotId;
const timings=[], edits=[], ledger=new Map();
let maxBytes=0, maxGzip=0;
const query = (a,b)=>({teamA:rosters[a].teamId,teamB:rosters[b].teamId,snapshotId,from:2023,through:2026});
for(let a=0;a<10;a++) for(let b=a+1;b<10;b++) {
  const start=performance.now();
  const [dto,reverse]=await Promise.all([adapter.history(query(a,b)),adapter.history(query(b,a))]);
  timings.push(performance.now()-start);
  assert.deepEqual(dto,reverse);
  const body=JSON.stringify(dto);
  maxBytes=Math.max(maxBytes,Buffer.byteLength(body));
  maxGzip=Math.max(maxGzip,gzipSync(body).length);
  for(const asset of dto.assets) {
    if(ledger.has(asset.assetId)) assert.deepEqual(asset,ledger.get(asset.assetId));
    ledger.set(asset.assetId,asset);
  }
  const swap = new Map([a,b].map(i=>[rosters[i].teamId,[rosters[i].entries[0].assetId]]));
  const started=performance.now();
  const teams=lib.compareHistory(dto,swap);
  edits.push(performance.now()-started);
  assert.ok(teams.length===2 && teams.every(t=>t.seasons.length===4 && t.seasons.every(s=>s.categories.length===12)));
}
assert.equal(calls,45);
assert.equal(ledger.size,397);
const twin = rosters.flatMap(t=>t.entries).filter(p=>p.mlbId===660271);
assert.equal(twin.length,2);
assert.equal(new Set(twin.map(p=>p.playerId)).size,1);
assert.equal(new Set(twin.map(p=>ledger.get(p.assetId).role)).size,2);
const lines = [...ledger.values()].flatMap(a=>a.lines.map(l=>[a.assetId,l.year,...Object.keys(l.stats).sort().map(k=>l.stats[k]??'-')].join('|'))).sort();
const hash=createHash('sha256').update(lines.join('\n')).digest('hex');
// Independent SQL digest of ordered role-specific components in the December 16 V5 restore.
assert.equal(hash,'325b1e5c38414e047f455baa7b3e5a867ba6ab52467f2968cd59a2613d0a351e');
const sample=query(1,2);
const short=await adapter.history({...sample,from:2026});
assert.equal(short.seasons.length,1);
assert.equal(short.assets.length,82);
const unknown='00000000-0000-4000-8000-000000000000';
const route=baseUrl+'/trade-analysis/history?';
for (const [change,status,method='GET'] of [
  [{from:2022},400],[{through:2027},400],[{through:2024,from:2025},400],[{teamA:sample.teamB},400],
  [{teamB:unknown},404],[{league:'other'},404],[{rosterSeason:2025},404],[{snapshotId:unknown},409],
  [{teamA:'x'},400],[{},200,'HEAD'],[{},405,'POST'],
]) {
  const response=await fetch(route+new URLSearchParams({league:'uti',rosterSeason:2027,...sample,...change}),{method,redirect:'error'});
  assert.equal(response.status,status,JSON.stringify(change));
  if(method==='HEAD') assert.equal(await response.text(),'');
}
await assert.rejects(api.tradeHistory({...sample,snapshotId:unknown}),e=>e.status===409);
assert.notEqual((await api.seasonRosters()).rosters,rosters);
const p95 = values => Math.ceil(values.sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1]);
const cold = Math.round(timings.shift());
console.log({pairs:45,assets:ledger.size,lines:lines.length,hash,maxBytes,maxGzip,cold,
  warmP95ms:p95(timings),editP95ms:p95(edits)});
injector.destroy();
