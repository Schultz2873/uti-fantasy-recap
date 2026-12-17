UTI Fantasy Baseball

## Repository layout

| Area | Entry points and source |
| --- | --- |
| Pages and Angular features | One folder per page in `src/pages/`, with the HTML document, Angular components, templates, and feature state together |
| Shared Angular UI and styles | `src/shared/` and `src/styles/` |
| League calculations | Fantrax analytics and championship odds in `src/domain/league/` |
| Static files | Weekly recaps in `public/archive/`, images in `public/media/`, and mockups in `public/previews/` |
| Trade rules and tests | Ranking tiers, package comparisons, and roster matching in `src/domain/trades/` |
| Data and automation | Snapshots in `data/`, import and update commands in `scripts/`, scheduled jobs in `.github/workflows/`, and reports in `exports/` |

The Node scripts are grouped by purpose. Use `scripts/fantrax/` for Fantrax imports,
`scripts/rankings/` for external dynasty rankings, `scripts/player-values/` for
the scoring models and refresh commands, `scripts/mlb/` for MLB and The Show
updates, and `scripts/reports/` for audits and exports.

## Angular development

The Spring Boot API lives in the separate [uti-fantasy-baseball-backend repository](https://github.com/Schultz2873/uti-fantasy-baseball-backend).

Use Node 22.22.3+, 24.15+, or 26.x, within those release lines.

```sh
npm ci
npm start
```

In Windows PowerShell, call the npm command launcher directly if the script execution policy blocks `npm.ps1`.

```powershell
npm.cmd ci
npm.cmd start
```

Open `http://127.0.0.1:4200`. The local preview uses Spring Boot for the Team lineup and shows the static snapshot if the API is unavailable. Use `npm run start:static` for static-only development. Re-run the start command after editing source files. See [ROADMAP.md](ROADMAP.md) for backend startup and data-source settings.

- `src/` contains the Angular bootstrap and Tailwind stylesheet. Under `src/pages/`, each feature keeps its standalone components next to their templates and state.
- Each `*.document.html` file defines a published page's metadata and resource links. If the page has a native Angular template, edit the adjacent `*-page.html` to change what the page displays.
- The homepage recap, scoreboard, standings, draft countdowns, and prize pool use Angular components and a shared TypeScript data service in `src/pages/home/`. Top MLB Players has its own Angular panel, data service, and ranking functions in `src/pages/home/category-leaders/`.
- The homepage Home Run Pool champion card and the standings page share the TypeScript standings rules and Angular data service in `src/pages/home-run-pool/`. Update pool picks and season settings in `data/homerun-pool.js`.
- Draft Night uses standalone components and a page-scoped TypeScript state service in `src/pages/draft-night/`. The on-screen board, commissioner controls, clock, persistence, and display-tab sync use the same session state.
- The disabled Trending Available template and scripts are grouped in `src/pages/home/trending-available/`. The Angular build leaves those files out of the published site.
- Record Book and its All-Star archive render through Angular templates in `src/pages/record-book/`. Edit the 2026 All-Star roster in `data/all-stars.js`.
- The Trade Analyzer's TypeScript data service loads the roster and rating snapshots. Its existing browser view handles interactions and shares pure tier and package calculations in `src/domain/trades/`.
- MLB Top 100 lives in `src/pages/mlb-top-100/`. Its TypeScript data service reads the ranking, ownership, and logo snapshots. The Angular page handles search, filters, and temporary ownership edits.
- The Fantrax API client is a Node TypeScript module in `scripts/fantrax/`. It shares the existing import jobs' credential handling. Run `npm run typecheck:scripts` to check Node TypeScript files.
- `scripts/build/build-site.mjs` generates the page registry in `src/generated/`, builds the standalone Angular components, and publishes the existing HTML URLs. Archived recaps keep their static content and share the Angular header.
- Tailwind utilities are available in Angular templates. Preflight is omitted so the existing stylesheet cascade and form styling are preserved.
- `npm run build` produces the publishable site in `dist/uti-fantasy-baseball/browser/`. Configure hosting to publish that output directory. If GitHub Pages currently serves the source branch root, switch it to a deployment that uploads the build output. The built site keeps the existing `.html` paths, query strings, and weekly archive files.
- `npm test` runs the existing league and feature tests.

Robot Locker preview:
- Open `robot-locker.html` or choose Robot Locker in League Hub.
- The locker currently focuses on Slugger only, with explicit body, face, torso, hand, and foot anchors for equipment. Existing outfits saved on other robot bodies migrate to Slugger while retaining eligible gear. Select a team, color, and available gear; the matchup preview updates immediately. Team colors tint the home jersey and cap; the robot's original metal finish stays intact.
- The cap, home/away jerseys, bat, and mitt use complete fitted character renders. `public/media/assets/robots/slugger-fitted-bat-v1.png` has Slugger gripping the bat; `slugger-fitted-mitt-v2.png` uses a smaller glove resting at the hip with a visible forearm/wrist connection. Each atlas has four 627px cells for home/away and cap/bare head. Source `slugger-fitted-outfits-v1.png` remains as the clothing-only reference. Gold/team colors and earned equipment finishes affect only selected regions. Other gear remains prototype art and needs an equivalent fitted artwork pass.
- The batting helmet uses `public/media/assets/robots/slugger-fitted-helmet-v1.png`, with home/away columns and bat/mitt rows. It is rendered directly around Slugger's head and ears; no separate helmet overlay remains. Other headwear still selects the earlier cap/bare-head outfit atlases.
- Eye gear now uses `public/media/assets/robots/slugger-optic-visors-v1.png`: Cyclops-style single red optic slit in gold or gunmetal housing, painted into complete head renders. Atlas columns are cap/helmet/bare head; rows are the Rare/Epic visor designs. Existing `clean` and `precision` item IDs and achievement requirements are retained. Unequipping restores the original eyes. Cap colors affect only cap fabric, not the red lens.
- Gear is a wearable achievement collection: 21 items across headwear, jerseys, hands, visors, shoulders, power cores, back, cleats, and companions. Common starter gear is included; Rare, Epic, and Legendary gear follows proposed achievement rules.
- `src/pages/robot-locker/robot-rewards.ts` derives preview unlocks and progress from the 2026 weekly archive and recorded 2026 season finishes. The same feature folder contains the SVG renderer and tests. Paired official 16-category scores must agree; missing or duplicate rows are excluded. Matchup/category ties do not count as wins; weekly HR-lead ties share the reward and require all ten teams. Unavailable sources and commissioner awards stay unverified.
- This is a browser-local prototype, not authenticated ownership. Each team's selected outfit persists separately in localStorage; unlocked inventory is recomputed from source data, not trusted from local storage. The page explicitly uses the 2026 archive; update its snapshot binding before connecting another season's weekly dataset.
- Account linking, shared outfits across devices, and server-verified unlocks require the future backend. Saved local data is validated for rendering but is not a security boundary.
- Checks: `node --test src/pages/robot-locker/robot-locker.test.mjs src/pages/robot-locker/robot-rewards.test.mjs`. The old Locker controller is a test fixture in that feature folder. See `docs/robot-achievements.md` for the achievement catalog and backend plan.

Draft Night:
- The navy/teal dashboard shows Best Available, the full round-by-round board,
  and the latest six picks together. Full board expands the table; selection
  filters show prospects, auction, or both. Scroll to inspect all teams/rounds.
- Auction board rounds follow nomination turns; multiple wins by the same team
  in a nomination round stack in that team's cell. Passes remain in the history.
- Open `draft-night.html` through the website (ES modules require HTTP hosting).
- Verify roster counts after cuts under Commissioner desk before drafting.
- The prospect stage repeats the draft order; confirm Fantrax minor eligibility
  for each selection. Pass skips a turn. Switch to Auction draft for sales.
- Auction sales use whole dollars, with a provisional $1 minimum. Record the
  final winner after live bidding; apply handbook tie rules in the room.
- Additional fund purchases add $50 of auction funds per $10 real-money purchase.
- Open the big-screen link in the same browser on the commissioner computer.
  Both tabs must use the same site origin and browser profile. Other devices
  do not synchronize. This is a local workstation, not authenticated multiuser access.
- State persists in localStorage. Export JSON backups; restore replaces the
  current session after confirmation and can be undone during that session.
- Picks do not write to Fantrax. Available rankings exclude cached rostered
  players; refresh the roster cache after cuts. Rankings do not verify eligibility.
- Draft Night is linked from the homepage draft card and League Hub menu.

Trade package comparison:
- The optional extra-player-slot adjustment deducts a replacement score for each
  extra player in the larger package. Picks do not consume player slots. Equal
  player counts keep their original totals. Adjusted totals cannot fall below zero.
- Replacement score is the median of the ten highest rated current free agents
  (or all rated free agents if fewer than ten). It follows the selected score mode.
  If none are rated, comparison uses raw totals. This assumes comparable roster
  slots; actual cuts, position needs, minors, and IL capacity may differ.
- The analyzer displays raw totals, deductions, and the baseline and offers a
  checkbox to disable the adjustment. Individual ratings remain unchanged.
- Run `node scripts/reports/audit-dynasty-ratings.mjs` to regenerate
  `exports/dynasty-ratings-audit.md`. This checks model consistency and highlights
  assumptions; it does not validate future performance or trade market prices.
- Tests: `node --test src/domain/trades/trade-package-values.test.mjs`.

Dynasty outlook and performance views:
- `scripts/player-values/dynasty-outlook.mjs` combines the unadjusted FantraxHQ rank-derived
  baseline with user-exported 2024?2026 actual Fantrax scores, weighted 60% for
  2026, 30% for 2025, and 10% for 2024. Each season is also weighted by workload;
  missing seasons retain their share in the expert baseline. Full-sample weights
  are 70% baseline / 30% actual production. No additional age or scarcity bonuses.
- Production weight shrinks linearly with workload, reaching 30% at 500 AB,
  150 IP for starters, or 60 IP for relievers. A missing score contributes no
  production weight; a prospect with an expert baseline keeps that baseline.
- These weights and thresholds are provisional assumptions, not a fitted or
  validated dynasty forecast. The source ranking already supplies long-term judgment.
- No expert baseline means no dynasty score; an actual performance score alone
  is not used to invent future upside. Draft-pick estimates stay manual.
- The analyzer defaults to Dynasty outlook and offers 2026 league performance
  separately. Changing the view preserves both trade packages and raw scores.
- Tests: `node --test scripts/player-values/dynasty-outlook.test.mjs`.

Fantrax actual-season player scores (trade analyzer display):
- The analyzer's main score now uses the user-confirmed 2026 actual-stat exports,
  cached in `data/fantrax-player-scores.js`, with full precision preserved.
- Refresh with `node scripts/fantrax/import-fantrax-player-scores.mjs --season 2026 --hitters "hitters.csv" --pitchers "pitchers.csv"`.
  It validates both files before replacing the cache. This is a manual CSV update;
  roster and MLB-stat jobs do not refresh these exported scores.
- Score is copied directly, without the model's rank curve or scoring adjustment.
  Empty overall ranks are unrated even if the CSV's Score cell says zero.
- Current ownership remains sourced from `data/rosters.js`. Export Status values
  are never used for ownership. Hitter/pitcher Ohtani entries remain separate.
- Dynasty estimates stay separate in Rating details; source performance scores
  do not replace the shared dynasty values used for title odds.
- A performance comparison cannot determine dynasty trade fairness. Prospects
  without a ranked actual score and draft picks prevent a complete verdict.
- Tests: `node --test scripts/fantrax/fantrax-player-scores.test.mjs`.

FantraxHQ dynasty baseline:
- League scoring adjustment: source ranks stay unchanged. For established MLB
  samples, estimated points compare the mean z-score in UTI's 8 hitting or 8
  pitching categories against a conventional 5x5 benchmark (R/HR/RBI/SB/AVG;
  W/SV/K/ERA/WHIP). This is a benchmark, not a claim about FantraxHQ's exact model.
  Each z-score of difference changes baseline points by 10%, capped at +/-15%
  before rounding. This is a bounded modeling assumption, not a validated forecast.
  Prospect labels, limited samples, and missing expert ranks receive no adjustment.
  The player details show baseline points and the league adjustment separately.
  This step does not estimate 10-team replacement levels or positional scarcity.
- To import a downloaded CSV instead of fetching the website:
  `node scripts/rankings/update-fantraxhq.mjs --csv "path/to/rankings.csv" --source-date YYYY-MM-DD`.
  Use the rankings publication/update date, not the download date. The importer
  reads the Roto column even when the file is sorted by Points, preserves UTF-8
  names, and validates the full table before writing. Then regenerate shared
  values with `node scripts/player-values/update-player-values.js`.
- `node scripts/rankings/update-fantraxhq.mjs` reads the public Roto table at
  https://fantraxhq.com/fantasy-baseball-dynasty-rankings/ and caches numeric ranks,
  names, positions, teams, and source date in `data/fantraxhq-rankings.js`.
- The **Update FantraxHQ Dynasty Rankings** workflow checks weekly and can be
  run manually. Changed columns, invalid ranks, or incomplete tables fail before
  replacing the cache. No account or key is used; no access blocks are bypassed.
- The imported source rank replaces the old weighted dynasty formula for matched
  players. Source date and attribution appear in the analyzer. Extended-rank gaps
  are preserved, and missing players keep separately labeled local estimates.
- Trade points use the site's curve `round(100 / sqrt(1 + (rank - 1) / 25))`.
  Those points are not source-published prices or calibrated trade market values.
- MLB production/category profiles remain independent. The source targets
  15-team roto, while UTI's category analysis uses its own league format.
- The source's DH-only Ohtani entry applies to the hitter asset, not the pitcher.
- Tests: `node --test scripts/rankings/fantraxhq.test.mjs`.

Stats-based category profiles (separate from dynasty trade points):
- `node scripts/player-values/update-mlb-stat-values.mjs` reads public MLB regular-season
  statistics and caches `data/mlb-stat-snapshot.js`. No paid rankings or API key.
- The weekly **Update MLB Stats-Based Player Values** workflow refreshes the
  snapshot and shared player values. `MLB_STATS_SEASON` can override the latest year.
  January through March defaults to the prior season; April onward uses this year.
- Three seasons are weighted 60/30/10. All counting totals retain observed workload;
  there is no automatic extrapolation of a partial season to a full season.
- Hitting: R, HR, RBI, net steals (SB-CS), batting average, TB, strikeouts, BB.
  Pitching: W, losses, QS, net saves (SV-BS), K, ERA, WHIP, opponent AVG.
- Rates become contributions above the MLB comparison baseline, weighted by AB
  or actual innings (outs / 3). Hitter strikeouts use expected-minus-actual K at
  the baseline PA rate so greater playing time alone is not punished twice.
- Category contributions become equal-weight z-scores within separate hitter and
  pitcher pools (minimum weighted 100 PA / 20 IP). Z-scores are capped at +/-3.
  Production points = 50 + 15 * mean category z-score, bounded 1–100.
- Observed production does not overwrite dynasty points. The dynasty estimates
  retain their separate manually maintained inputs, including age and upside.
  Limited MLB samples must not automatically erase a prospect's long-term value.
- The analyzer reconciles against `data/rosters.js`, not historical owner data.
  All rostered players remain selectable. Missing valuations show as Unrated
  and prevent a complete winner/fairness verdict rather than counting as zero.
- Players match by normalized name plus birth date where available; ambiguous
  matches are excluded. Ohtani hitter/pitcher assets use separate MLB stat groups.
  Verified statistical role overrides a generic position when building categories.
- Prospects, tiny samples, and unmatched players retain provisional local values.
  Healthy players versus injured players are not inferred from a missing stat line.
  A zero latest-season sample is labeled limited, not described as an injury.
- Team needs, risk labels, upside tiers, draft pick values, and fallback prospect
  values remain manually maintained. This is a production-based estimate, not
  expert consensus, future projections, or an objective price for a trade.
- The snapshot stores weighted stat inputs so the calculation is reproducible.
  Incomplete responses abort before replacing the existing snapshot.
- Tests: `node --test scripts/player-values/player-stat-model.test.mjs scripts/player-values/player-values.test.mjs`.

FantasyPros dynasty ratings:
- Obtain a production API key from https://www.fantasypros.com/api-data/ and
  add it to GitHub Actions secrets as `FANTASYPROS_API_KEY`. Free sample access
  is for prototypes; choose access that covers the site's use.
- Run **Update FantasyPros Dynasty Rankings** manually to activate; it then
  checks weekly on Wednesdays. The optional season input overrides the current year.
- The importer requests MLB, overall (`ALL`), dynasty (`DYN`), roto (`ROTO`)
  rankings from the documented v2 API. It stores only ranking fields, not the key.
- Until a valid import succeeds, existing estimates stay active. Missing keys
  produce a workflow warning; invalid responses fail without overwriting data.
- Matched expert ranks are converted to this site's estimated points using
  `100 / sqrt(1 + (rank - 1) / 25)`, rounded to an integer. This is a local
  display scale, not a FantasyPros trade value or a calibrated trade price.
  Dynasty age/upside weights are not added again to those expert ranks.
- Unmatched or ambiguous players retain local estimates. Combined Ohtani ranks
  are not assigned to both of Fantrax's separate hitter/pitcher assets.
- Category impact remains heuristic until a separate projection import is added.
- Tests: `node --test scripts/rankings/fantasypros.test.mjs scripts/player-values/player-values.test.mjs`.

Fantrax updates use the documented REST API with an identifying User-Agent.
Set `FANTRAX_API_KEY` in the local process environment and GitHub Actions secrets
for roster and weekly imports. League requests also accept an optional
`FANTRAX_SECRET_ID`. Credentials travel in the POST body. Keep them out of
URLs, logs, browser code and version control.

- `scripts/fantrax/update-rosters.js` refreshes current rosters daily.
- `scripts/fantrax/import-fantrax.js` imports completed weekly category totals on Mondays
  and Tuesdays, keeping existing AB/H/IP values and excluding consolation games.
- League IDs for each season are configured in `scripts/fantrax/fantrax-config.js`.
- Test the API conversion with `node --test scripts/fantrax/fantrax-weekly.test.js`.

The weekly importer no longer uses `FANTRAX_COOKIE`. After the first successful
GitHub run of the updated workflow, that old repository secret can be removed.
Unexpected API data or an unresolved playoff tie stops the import before files
are written, preserving the saved data for review.

Trade analyzer baseball tiers:
- Player cards, search, rosters, and package summaries display baseball tiers instead of point totals.
- Dynasty labels follow overall FantraxHQ ranks: 1-25 Franchise Player, 26-75 All-Star, 76-175 Core Starter, 176-350 Role Player, 351+ Depth Piece. Missing ranks remain Unrated.
- Only members of the shared MLB Top 100 list in tools/players-data.js qualify as prospects; old risk/future flags are ignored for membership. These players use Blue-Chip (1-75), Strong (76-175), and Developmental (176+) Prospect labels on the same overall list. Performance mode instead uses actual-season overall ranks and regular player labels.
- Picks retain year and round. Package tiers are counted, never summed. The trade assessment retains the existing provisional valuation model and roster-space adjustment.
- Tests: `node --test src/domain/trades/baseball-tiers.test.mjs`.
