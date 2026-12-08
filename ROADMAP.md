# UTI Fantasy Baseball frontend roadmap

## Phase 2B · Team lineup

Phase 2A initialized the local PostgreSQL database and imported the 2027 roster snapshot. The Team lineup now supports the versioned Spring Boot API in local development. The production build uses the checked-in snapshot for GitHub Pages.

### Run locally

1. Start the local PostgreSQL 17 instance with the initialized `uti_fantasy_baseball` database. In the sibling `uti-fantasy-baseball-backend` checkout, use JDK 21 and set `DB_PASSWORD` in the shell. Set `DB_URL` and `DB_USER` there if your setup differs from `jdbc:postgresql://localhost:5432/uti_fantasy_baseball` and `uti_app`. See the backend's `LOCAL-DATABASE.md` for the initialization steps and secure PowerShell password prompt. Start Spring Boot with `./mvnw.cmd spring-boot:run`.
2. In the frontend checkout, run `npm.cmd ci` and `npm.cmd start`. Open [the Team page](http://localhost:4200/team.html). The lineup reports the roster source and snapshot date.
3. To work with the static data, run `npm.cmd run start:static` in place of `npm.cmd start`. Use `npm.cmd test` and `npm.cmd run build` to test and verify the production build.

The local API server forwards same-origin GET requests under `/api/v1/` to Spring Boot on port 8080. Set `UTI_API_ORIGIN` in the frontend terminal to use a different upstream and `UTI_FRONTEND_PORT` if port 4200 is occupied. This loopback proxy requires no CORS changes. For future direct browser access to a hosted API, configure an explicit origin allowlist or use a same-origin reverse proxy.

Angular's `local-api` build configuration selects `src/shared/league-api/league-api-config.local.ts`. That file holds the versioned base URL, league slug, roster season and `staticFallback` setting. Set `staticFallback` to `false` to test API errors directly, then restart the frontend. An unavailable requested season shows an empty state. Failed HTTP requests use a labeled static fallback when enabled. Refresh the page to retry after a fallback.

### Current scope and follow-up

- The Team lineup reads the configured roster season. The separate Season stats tabs and Team cornerstones still use their existing static sources. MLB The Show ratings remain a static overlay.
- The API currently exposes a per-team roster endpoint. The lineup makes one request per season team to preserve league-wide rating ranks, caches successful reads for the page session, and checks that every roster came from the same observation. A season-wide roster endpoint could reduce that request count.
- Enable production API reads after a hosted backend and its browser access configuration have been verified. Move other consumers one at a time after checking snapshot parity.
- Keep Spring AI on the long-term backend roadmap. Give future AI tools access to the shared league, roster, player and statistics read services so they can reuse the same data and rules.
