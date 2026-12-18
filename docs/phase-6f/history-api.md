# Phase 6F.3 | Local roster history contract

Local code only, after frontend 357a79757ad26833fd12d7055817aa69252ca738 and backend a5ddb9761275e9b985bb024665cce4e16c41b9a9. No UI or production activation. Data represents past regular seasons for players on a selected roster. It does not reconstruct who owned the players during those seasons or predict future production.

## Request

```http
GET /api/v1/trade-analysis/history?league=uti&rosterSeason=2027&snapshotId={uuid}&teamA={seasonTeamUuid}&teamB={seasonTeamUuid}&from=2023&through=2026
```

All seven parameters are required. The two distinct season team IDs must belong to the latest published UTI snapshot. The inclusive range may contain one to four consecutive years in 2023–2026. No hypothetical trade, player selections, picks or cuts go to the server. HEAD is supported. The production filter defaults to hidden (PUBLIC_TRADE_HISTORY_ENABLED=false), with the same origin policy as other versioned reads if ever separately approved. Angular tradeHistory is true only in the local API configuration. The data loader also requires tradeRoster and an API source.

- 200 includes partial and missing observations. HTTP caching is disabled. The Angular client shares only concurrent reads for the same snapshot, canonical team pair and range.
- 400 covers malformed input, repeat teams and unsupported ranges. 404 covers unavailable scope and the disabled production route. 409 means the snapshot changed. LeagueApi evicts cached rosters and teams and propagates the error. A future panel must reload the builder once, revalidate selected UUIDs and explain removals before requesting history again. Never replace the snapshot under an existing comparison.
- 503 covers unavailable data access or inconsistent row counts. An enabled production route rejects write methods with 405. No write handler exists.

## Response

See [shared DTOs](../../src/shared/league-api/league-api-dtos.ts). Both version fields are 1. The top level includes leagueId, rosterSeason, snapshotId, observedOn, importedAt, teamIds, seasons and assets. Associate teams by UUID, independent of ordering. Each year identifies the latest observation by observed time, import time then UUID, plus exportVersion and status. Missing years remain explicit. Each asset has assetId, playerId, ownerTeamId, role and a chronological line per year. Each line has year, status, stats and missingFields. Status is AVAILABLE, PARTIAL, NO_ROLE_STATS, NO_OBSERVATION or UNRESOLVED_IDENTITY.

Two set queries run in a repeatable-read, read-only transaction. Scope and expected membership are checked first. The second joins the selected years to both rosters, then joins season totals by observation, player and role. No player name, club split or rank is a join key. A missing component stays null even if an older observation contains it.

## Client calculations

Use TradeAnalyzerData.history only on explicit expansion against the same database snapshot. No new view is present yet. Keep the existing detailed analysis collapsed. Hold a validated response for edits and pass compareHistory a map from sending team IDs to outgoing fantasy asset UUIDs. Draft picks and hypothetical cuts are excluded. A transfer moves just the selected role. Reject duplicate, unknown or wrong-owner assets.

Every team and year has 12 before/after measurements with value, covered and eligible counts, a signed after-minus-before delta and lowerIsBetter. Uncovered statistics and zero combined denominators yield null. Accumulate each category over players with all its own required components, including zero-out lines. Divide once after summation and defer rounding to display.

|Category|Pooled components|
|---|---|
|R, HR, RBI, TB, BB|runs, home_runs, rbi, total_bases, walks respectively|
|NSB|stolen_bases − caught_stealing|
|AVG|hits / at_bats|
|K|strike_outs|
|SV+H|saves + holds − blown_saves|
|ERA|27 × earned_runs / outs|
|WHIP|3 × (hits_allowed + walks_allowed) / outs|
|BAA|hits_allowed / opponent_at_bats|

## Local checks

Run `node scripts/reports/check-trade-history.mjs 18087` from the frontend with the new backend on loopback against the December 16 V5 restore. The harness compiles the Angular services with esbuild and exercises dependency injection and HttpClient using a fetch transport that allows only the configured loopback origin. It checks 45 pairs in both directions, 397 assets and 1,588 rows. Independent SQL below returns the expected row count and digest. Match only this fixed restore. No data or API keys are exported.

Observed maximum JSON size 93,458 bytes, 11,494 bytes with simulated gzip. Repeat-run local pair p95 was 11 ms, including validation. Local edit p95 rounded up to 1 ms. These timings use Node and a warm local service. They do not measure deployed compression or browser rendering.

```sql
WITH roster AS (
 SELECT id FROM roster_snapshot WHERE season_id IN (SELECT id FROM season WHERE year=2027 AND league_id IN (SELECT id FROM league WHERE slug='uti'))
 ORDER BY observed_on DESC,imported_at DESC,id DESC LIMIT 1
), latest AS (
 SELECT DISTINCT ON (season) season,id FROM mlb_stat_observation WHERE season between 2023 AND 2026 AND game_type='R'
 ORDER BY season, observed_at DESC, imported_at DESC,id DESC
), members AS (
 SELECT asset_id,role,player_id FROM roster_entry JOIN player_asset ON asset_id=player_asset.id WHERE snapshot_id=(SELECT id FROM roster)
), facts AS (
 SELECT observation_id,player_id,'HITTER' AS role, ARRAY[at_bats,caught_stealing,hits,home_runs,rbi,runs,stolen_bases,total_bases,base_on_balls] AS components FROM mlb_batting_total
 UNION ALL
 SELECT observation_id,player_id,'PITCHER',ARRAY[blown_saves,earned_runs,hits,holds,at_bats,outs,saves,strike_outs,base_on_balls] FROM mlb_pitching_total
), lines AS (
 SELECT asset_id,season,asset_id::text||'|'||season||'|'||array_to_string(coalesce(components,array_fill(NULL::integer,ARRAY[9])),'|','-') AS line
 FROM members CROSS JOIN latest LEFT JOIN facts ON members.player_id=facts.player_id AND members.role=facts.role AND observation_id=latest.id
)
SELECT count(*),encode(sha256(convert_to(string_agg(line,chr(10) ORDER BY asset_id,season),'UTF8')),'hex') FROM lines;
```
