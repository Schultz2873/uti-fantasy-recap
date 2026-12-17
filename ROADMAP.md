# UTI Fantasy Baseball frontend roadmap

## Fantrax authentication recovery · December 16, 2026

Roster and weekly imports require the runtime secret `FANTRAX_API_KEY`. Configure it separately in GitHub Actions and the private Railway roster worker. Keep the frontend browser build free of credentials. The 2027 roster and 2026 results mappings remain independent.

The authenticated export matched all 397 assets on ten teams in the December 15 snapshot. Linux and Windows exports agreed. V5 dry run and apply passed on an isolated restore. Use this change's full commit SHA as `FANTRAX_EXPORTER_REF` with the V5 backend. See the backend FANTRAX-SYNC.md for the recorded pin and recovery sequence. Production verification is pending. Phase 6E.5 remains on hold.

## Phase 3B · Production Team lineup

The Spring Boot API runs on Railway with private PostgreSQL networking. The GitHub Pages production build loads the 2027 Team lineup from `https://api.utifantasybaseball.com/api/v1`. Railway allows the browser origin `https://utifantasybaseball.com`. API reads display the observation date. Failed requests display the date and source of the checked-in fallback.

### Run locally

1. Start the local PostgreSQL 17 instance with the initialized `uti_fantasy_baseball` database. In the sibling `uti-fantasy-baseball-backend` checkout, use JDK 21 and set `DB_PASSWORD` in the shell. Set `DB_URL` and `DB_USER` there if your setup differs from `jdbc:postgresql://localhost:5432/uti_fantasy_baseball` and `uti_app`. See the backend's `LOCAL-DATABASE.md` for the initialization steps and secure PowerShell password prompt. Start Spring Boot with `./mvnw.cmd spring-boot:run`.
2. In the frontend checkout, run `npm.cmd ci` and `npm.cmd start`. Open [the Team page](http://localhost:4200/team.html). The lineup reports the roster source and snapshot date.
3. To work with the static data, run `npm.cmd run start:static` in place of `npm.cmd start`. Use `npm.cmd test` and `npm.cmd run build` to test and verify the production build.

The local API server forwards same-origin GET requests under `/api/v1/` to Spring Boot on port 8080. Set `UTI_API_ORIGIN` in the frontend terminal to use a different upstream and `UTI_FRONTEND_PORT` if port 4200 is occupied. The loopback proxy requires no CORS changes.

Angular's `local-api` build configuration selects `src/shared/league-api/league-api-config.local.ts`. That file holds the versioned base URL, league slug, roster season and `staticFallback` setting. Set `staticFallback` to `false` to test API errors directly, then restart the frontend. An unavailable requested season shows an empty state. Failed HTTP requests use a labeled static fallback when enabled. Refresh the page to retry after a fallback.

### Roll production back to static rosters

For a temporary outage, the production lineup automatically shows the dated static snapshot after a failed API request. To skip API requests entirely, set `source: 'static'` in `src/shared/league-api/league-api-config.production.ts`, run `npm.cmd test` and `npm.cmd run build`, then publish through the normal GitHub Pages workflow. Confirm the Team lineup shows **Static roster snapshot**. Restore `source: 'api'` and publish a new build after the backend recovers.

### Current scope and follow-up

- The Team lineup reads the configured roster season. The separate Season stats tabs and Team cornerstones still use their existing static sources. MLB The Show ratings remain a static overlay.
- The API currently exposes a per-team roster endpoint. The lineup makes one request per season team to preserve league-wide rating ranks, caches successful reads for the page session, and checks that every roster came from the same observation. A season-wide roster endpoint could reduce that request count.
- Move other consumers one at a time after checking snapshot parity.
- Keep Spring AI on the long-term backend roadmap. Give future AI tools access to the shared league, roster, player and statistics read services so they can reuse the same data and rules.

## Phase 4 · Fantrax roster synchronization

The versioned roster export powers the private Railway cron worker. The existing frontend roster and standings jobs keep publishing their static data. Team lineups continue to show the API observation date or the dated static fallback. See `FANTRAX-SYNC.md` in the standalone backend checkout for the monitoring and recovery procedures.

## Phase 5A · MLB data foundation

The shared MLB collector can export raw regular-season totals for a bounded local database import. The frontend continues to consume its existing lineup, fallback, standings and trade datasets. See `PHASE-5-DATA-ARCHITECTURE.md` in the standalone backend checkout for the dataset inventory and future consumer migration order.

## Phase 5B · First statistics consumer

The proposed first consumer is a read-only MLB season totals panel in the Team lineup's existing Player details card. The Home category leaders retain the MLB feed because the first database schema lacks holds and MLB club metadata. Keep the weighted trade inputs in place. See `PHASE-5-DEPLOYMENT.md` in the backend checkout for the parity results and the production rollout checklist.


## Phase 6A · Player Details MLB totals

Team Player Details loads batting and pitching on selection for MLB seasons 2023–2026. The default is 2026, independent of the 2027 roster season. The production build uses `https://api.utifantasybaseball.com/api/v1`. A failed statistics request leaves the selected player's roster information and The Show rating available. The 2022 fantasy season remains standings-only. Home, Trade Analyzer, MLB Top 100 and historical standings retain their existing data sources.

Keep the Phase 6A frontend change off `main` until the Railway API flag is enabled and release checks pass. GitHub Pages builds current `main` after pushes and successful configured scheduled refreshes. For a frontend rollback, revert the Phase 6A frontend change on current `main` and verify the new Pages deployment. See `PHASE-6-PLAN.md` in the backend checkout for the backend-first release and rollback sequence.


## Phase 6C · PostgreSQL Home MLB leaders

The Phase 6C release build requests category leaders from the production league API at `https://api.utifantasybaseball.com/api/v1`. It falls back to both legacy MLB groups together if the database response fails or is incomplete. Seasons before 2023 make no category leader requests. The 2022 archive remains standings-only. Database leader owners come from the latest UTI roster snapshot by MLB ID and fantasy role. Home cards, season selection and trade inputs retain their existing layouts and behavior. See `PHASE-6C-PLAN.md` in the standalone backend checkout for formulas and the local verification.

## Phase 6D · Fantasy-week category leaders

The V5 production API is live with 24 verified 2026 fantasy weeks and 26 provisional 2027 windows. The audit matched 288 cards and 812 leader entries, including current ownership by MLB ID and fantasy role. The published production frontend enables Fantasy Week for 2026 and 2027 and retains Full Season for 2023–2026. The 2022 archive remains standings-only. Provisional weeks without completed games show an empty weekly state.

Chrome verified the built Home controls against the live API, including desktop and mobile layouts, season caching, stable loading, headshots and current-owner Team links. All 92 frontend tests and the production build passed. The final desktop and mobile Leaders layouts are published on GitHub Pages. See `PHASE-6D-PLAN.md` in the backend checkout for the audit, rollout and rollback.


## Phase 6E · Hybrid MLB statistics synchronization

Phase 6E.1 adds a separate, locally implemented Railway worker for finalized MLB statistics, incremental game facts, and Fantasy Week leaderboards. Frontend contracts and production feature flags are unchanged. The worker awaits production approval. Phase 6E.2 adds a locally enabled Spring Boot current-season refresh with a five-minute shared cache, fresh role-specific ownership, and a separate MLB freshness note and refresh control. The new Angular production flag stays off. The existing season fallback and historical/weekly views remain in place. Phase 6E.3 adds an independently gated active Fantasy Week overlay. It uses the same Refresh stats control and shows provisional, finalized and stale results beside the separate roster snapshot date. Both on-demand production flags remain disabled. Verify the bulk season feed during a real regular-season game before calling it live. See `PHASE-6E-PLAN.md` in the backend checkout for the implementation stages and rollout gates.

The Phase 6E.3 frontend checkpoint is on redesign. Production still uses finalized season and Fantasy Week leaderboards with both on-demand options disabled. The offseason rollout and separate regular-season pilots are documented in the backend PHASE-6E-PLAN.md.

Phase 6E.4 passed on December 16, 2026. Linux AMD64 containers verified the V6 migration on a restored PostgreSQL 18.7 backup, the pinned V5 Fantrax worker and the restricted MLB worker on fixtures. The reconciliation dry run peaked at 360.5 MiB under a 1 GiB limit. All 20 backend tests and 94 frontend tests passed separately. Phase 6E.5 remains on hold pending recovery of the existing production Fantrax getPlayerIds error and deployment approval. Follow the backend PHASE-6E-PLAN.md runbook. Keep published reads enabled and both live pilots disabled.
