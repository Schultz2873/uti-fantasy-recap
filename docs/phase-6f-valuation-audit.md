# Trade Analyzer | December 17, 2026

See the [follow-up ranking audit, roster cost redesign and 30-trade study](phase-6f/trade-study.md) for the latest recommendations.

Local review of the December 16 restore and bundled scores. This records the original behavior before the approved market-grade and roster-cost revision. The candidate model below requires approval.

## Where values come from

1. The database supplies membership and role-specific asset IDs. The browser still supplies prices. In data/players.js, calculateDynastyValue rounds and clamps to 1–100 the sum of 28% production, 24% future, 14% age, 24% category fit and 5% best position, less 5% risk. Production rank ceilings 5/10/25/50/75/100/150/200/300/other give 100/96/90/82/74/68/58/48/36/24 (missing or ≥999 gives 20). Future tiers generational through depth give 100/94/88/82/74/65/54/42/28, prospect elite/high/medium/low give 90/82/70/55. Age ceilings 23/27/30/33/older give 100/90/75/50/25, unknown 50. C/SS/2B/3B/1B/OF/UTIL/DH/SP/RP/P give 100/90/75/70/50/50/35/30/80/60/55.
2. Category profiles start from role templates. scripts/player-values/player-stat-model.mjs uses weighted MLB totals (2026/25/24 at 60/30/10), comparing like roles with 100 PA or 60 outs. Counting contributions and volume-adjusted differences (e.g. H − league AVG × AB, expected ER − ER, expected baserunners − H − BB) become rounded 50 + 15 × z with z capped at ±3. The legacy profile includes 16 categories including net saves. Its average and the intermediate catalog price are separate from the final outlook. The future 12-category Roster History must use the published Category Leaders and Fantasy Week definitions including SV+H = saves + holds − blown saves.
3. The expert path uses FantraxHQ Roto (September 8). FantasyPros uses the same curve with a floor of one only in the absence of the MLB snapshot. A loaded FantraxHQ list overrides this rank and clears it on a missing or ambiguous match. It does not backfill individual gaps. Intermediate catalog prices and the optional 5×5 adjustment do not stack on the final price. scripts/fantrax/fantrax-player-scores.mjs imports the ranked export's Score directly for Performance (2026 import November 1). The provider's internal formula cannot be inferred from this export. Do not reconstruct it from the MLB profile.
4. scripts/player-values/dynasty-outlook.mjs anchors on expert rank k. E = round(100 / sqrt(1 + (k − 1)/25)). For each 2026/25/24 score F use w = .6/.3/.1 and r = min(1, AB/500 for hitters, IP/150 for SP or IP/60 otherwise). Convert baseball innings through outs. Missing score or exposure gives r = 0. Let s = Σwr and P = ΣwrF/s. **Current D = round₂(E + .30s(P − E))**. Use E alone at zero sample and leave D absent without rank. The stored display weight is rounded to three decimals after pricing. Age, position, risk and prospect rank have no extra final multiplier.
5. trade-analyzer-model.ts prices each 2027 or 2028 pick at max(1, round(base × multiplier)). Rounds 1–5 use 45/28/18/10/6. BB's, Goodyear, Me So Heorny, Dixon, John, Mactown, Mizerable, Bo, Gunnarrhea and BTA use .86/.92/.95/1/1/1.04/1.08/1.10/1.12/1.18 respectively. No year discount or ownership ledger. Picks have no Performance score.
6. src/domain/trades/trade-package-values.mjs sums each package to cents. With two packages and adjustment enabled, deduct the median of the highest ten rated catalog free agents in the selected mode per excess player on the larger player-count side, capped at its raw total. Picks occupy no slot. No pool means no adjustment. This assumes full rosters and a static availability proxy. Legacy fairness divides absolute rounded difference by max(1, both adjusted totals). Above 5/12/22% means small/clear/large gap.
7. baseball-tiers.mjs uses mode rank ceilings 25/75/175/350 for Franchise Player, All-Star, Core Starter, Role Player then Depth Piece. Dynasty Top 100 prospects use 75/175 for Blue-Chip, Strong then Developmental. Picks use year and round, missing ranks are unrated. Packages count labels.
8. Risk averages non-pick penalties rounded to an integer. Very low/low/medium/high/very high are 8/16/30/45/60, prospect hitter/pitcher 42/58, injured/reliever/aging 55/45/42. Mean age uses one decimal. Picks and Top 100 prospects are counted separately. These are editorial labels, not injury probabilities.
9. Legacy fit averages each incoming non-pick over the receiving team's hardcoded needs, treating missing categories as zero, then rounds the player mean. Without needs it averages category fit. No score gives a dash. Positive scores below 50 give D, then every five points from 50 through 90 give C−, C, C+, B−, B, B+, A−, A, A+. It ignores outgoing players and the retained roster. The separate impact list sorts differences of summed profiles by absolute size, favoring larger groups.

## Why both teams got D

|Player (MLB ID)|Age, role, risk|Rank → E|Scores 2026 / 25 / 24|Reliabilities|P|30% × s|D|
|---|---|---|---|---|---:|---:|---:|
|Trout 545361|35 OF high 45|154 → 37|72.18 / 62.94 / 32.04|1 / .912 / .218|68.3793|.26862|45.43|
|Alvarez 670541|29 OF medium 30|17 → 78|92.19 / 35.32 / 83.82|1 / .33 / 1|84.0960|.23970|79.46|
|Schlittler 693645|25 SP prospect pitcher 58|14 → 81|96.57 / 64.62 / no sample|1 / .486667 / 0|90.3171|.22380|83.09|

Trout is Core Starter, the others Franchise. All three identities check out. BTA receives 79.46 + 83.09 = 162.55 less one slot at (41.64 + 41)/2 = 41.32, leaving 121.23. BTA sends 45.43 and gains **75.80** (62.53% gap), or 117.12 without adjustment. Dixon loses the same amount. Performance ranks 136/7/3 give a separate 92.19 + 96.57 − 71.76 = 117 versus 72.18, a 44.82 gap.

BTA's R/HR/RBI/K/ERA vectors are (72,85,75,0,0) and (0,0,0,88,95). 415/10 rounds to **42, D**. Dixon's HR/RBI/TB/K vector is (70,58,64,0). 192/4 gives **48, D**. Cross-role zeros punish even complementary players. Alvarez addresses power and Schlittler addresses strikeouts and ERA. Dixon should check pitching depth after losing a starter. BTA receives average age 27 and risk 44 versus Dixon 35 and 45. Neither receives a Top 100 prospect. The stale prospect-pitcher risk tag despite 193⅔ innings illustrates why these labels need review.

## Proposed prices for approval only

Test **D′ = round₂(100 × ((E + .15 Σwr(F − E))/100)^1.6)**. Retain missing-rank and missing-sample rules. Halving the production coefficient limits overlap with expert opinion. The convex curve makes elite value harder to assemble from depth. Use the rank as the single prior for age trajectory, scarcity, upside and known injuries. Show changes across years, workloads, age and prospect status alongside it. Flag new injuries or role changes since publication for review. Require dated independent evidence and backtesting before any residual premium. Refresh ranks and calibrate against held-out trades by age, position and prospect cohort. The exponent and weight are hypotheses.

Use the same curve on neutral pick bases pending actual slot probabilities and year-specific draft outcomes. Recompute the median on transformed prices (23.55 here). Later use verified available players and actual cuts by eligible position. Never apply scarcity a second time. Review whether picks for players really require cuts. A full-slot charge nearly erases Trout against a pick.

Offline worksheet using the same catalog. Each cell shows left versus right after slot costs. These are pricing scenarios independent of ownership.

|Outgoing packages|Current|Candidate|
|---|---:|---:|
|Trout vs Alvarez + Schlittler|45.43 vs 121.23|24.21 vs 68.21 + 72.86 − 23.55 = 117.52|
|Soto vs Witt Jr.|96.09 vs 94.41|96.89 vs 94.00|
|Trout vs Witt Jr.|45.43 vs 94.41|24.21 vs 94.00|
|Soto + Chourio vs Witt Jr.|137.05 vs 94.41|148.48 vs 94.00|
|Bonemer + Holliday vs De Vries|35.68 vs 64|20.16 vs 48.97|
|2027 BTA first vs Dixon second + third|53 vs 46|27.87 vs 19.48|
|Trout vs Imanaga|45.43 vs 45.16|24.21 vs 22.24|
|Soto vs Raleigh + Rafaela|96.09 vs 50.41|96.89 vs 25.32|
|Ohtani H vs Soto|91.58 vs 96.09|88.71 vs 96.89|
|Ohtani P vs Skenes|unrated vs 83.80|unrated vs 76.96|
|Trout vs Dixon first|4.11 vs 45|0.66 vs 27.87|

The curve widens some close trades and can overcharge prospects. Keep the incumbent until calibration and approval. Do not transfer the hitter rank to Ohtani P.

## Superseded local display policy

Grade the advantage to each recipient using the current adjusted gap. Through 5% both get B. Above 5/12/22/40% the larger return and smaller return get B+/B−, A−/C+, A/C, A+/D respectively. These are value bands, not win probabilities. Fit never changes points. Suppress the verdict for incomplete, empty or negligible comparisons. Performance remains a historical score. Picks there are unsupported.

## Local verification

[Desktop](phase-6f/deal.png) · [Mobile builder](phase-6f/builder.png) · [Mobile verdict](phase-6f/verdict.png) · [Owner impact](phase-6f/impact.png)

106 frontend tests, 20 offline backend tests in the pinned runtime image and 5 backend script tests passed. Angular production build passed. Headless Chrome exercised keyboard selection, split identities, mode changes, picks, missing scores, outages, inconsistent snapshots and empty rosters. Mobile checks used emulation at 390 and 375 pixels. External image requests were blocked, so captures show initials.

## Identity and coverage

Across ten teams, 397 distinct UUIDs represent 396 players (223 hitter and 174 pitcher assets). 328 MLB and role joins, 55 reviewed links, one rank-only Elmer Rodríguez (catalog C conflicts with pitcher) and 13 without profiles. Those are Wilson Rodriguez, Tristan Peters, Tyler Stephenson, Alex McFarlane, Javier Sanoja, Cesar Perdomo, Joey Wiemer, Thomas Saggese, Joshua Kuroda-Grauer, Tommy White, Bradgley Rodriguez, Steven Okert and Zac Thornton. Preserve selection and missing scores. Jake/Jacob Latz and the correct Max Muncy (571970) gained 45.18 and 38.63 from previously absent ratings. Performance stayed unchanged. Dynasty covers 335, Performance 346, neither 12, Top 100 links 36. Ohtani H/P Performance is 80.31/83.82.

Restored matching hitter/pitcher season coverage is 132/103 in 2023, 146/117 in 2024, 172/140 in 2025 and 197/152 in 2026. 39 lack all four years. These counts measure database coverage only. Preview history uses bundled scores. No projection or roster-statistics endpoint is implied.
