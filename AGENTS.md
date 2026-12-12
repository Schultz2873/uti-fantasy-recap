# UTI Fantasy Baseball frontend

The Angular frontend and the Spring Boot API live in separate repositories. The backend checkout is expected beside this one at `../uti-fantasy-baseball-backend`. Keep database configuration and PostgreSQL credentials in the backend environment.

Use `npm.cmd start` in PowerShell for the local API pilot and `npm.cmd run start:static` to develop with the static snapshot. See [ROADMAP.md](ROADMAP.md) for PostgreSQL and Spring Boot startup and the API configuration. Run `npm.cmd test` and `npm.cmd run build` before handing off frontend changes.

Use the shared Angular HTTP client under `src/shared/league-api/` for versioned league endpoints. Keep lineup-specific mapping in the Team feature. Use backend team and asset IDs for API identity, keep hitter and pitcher assets separate, and preserve absent Fantrax IDs as absent. GitHub Pages builds use the Railway API at `https://api.utifantasybaseball.com/api/v1` for Team lineups, with a dated static fallback. See the roadmap for a static-only production rollback.

Keep the existing JavaScript roster export compatible with static consumers. The Railway worker uses the versioned `--sync-export` mode from a reviewed frontend commit. Keep roster and standings season mappings independent.

Phase 5A's MLB `--export-season` mode writes raw season totals to an explicitly supplied path. Keep that export independent of the weighted snapshot consumed by the trade model. Use the backend Phase 5 architecture guide for the local import and API.
