# Phase 6F | Decision on roster costs and dynasty pricing

December 17 local review. [All 62 missing prices and 30 trades](trade-results.md) · [Restored MLB exposures](workload.md) · [Incumbent formulas](../phase-6f-valuation-audit.md)

**Implemented in the local preview** — Market grades use full prices. Roster costs appear separately in detailed analysis. See [verified grades](trade-results.md#approved-local-market-grades) and [additional ranking research](ranking-review.md). Individual prices are unchanged. Trial the 1.2 exponent with 20% maximum production in a blind review against 1.2 with 30% and the incumbent. Nonlinear valuation remains an offline experiment. Static and production configurations retain the legacy analyzer.

## Provenance

The checked-in data/fantraxhq-rankings.js names the FantraxHQ fantasy baseball dynasty page and Roto format. scripts/rankings/fantraxhq-rankings.mjs locates the Roto table and reads Roto, Player, Pos. and Team. Position is metadata. Ranks cross positions in one sequence. The table includes Soto OF at 1, Witt SS at 2 and Skenes P at 10. It is an overall dynasty ordering, with no UTI-specific calibration.

|Stored player|Club|Position|Overall Roto|Converted anchor|Current dynasty|
|---|---|---|---:|---:|---:|
|Cam Schlittler|NYY|P|14|81|83.09|
|Yordan Alvarez|HOU|DH/OF|17|78|79.46|
|Mike Trout|LAA|OF|154|37|45.43|

All three resolved to these ranks in the live code path using the local restore. All 335 assigned ranks are unique across rostered assets and agree with hitter/pitcher role. This verifies how the app interpreted the stored data. It does not validate the expert's opinion or establish current market consensus.

- The importer reads page dateModified, **September 8, 2026**. Original publication and individual update dates are absent. December 16 at 22:05 UTC was the fetch. Eight local ranking revisions from October 31 (a8affbc1) through December 16 (100c1da5) have identical player arrays. These are one observation of expert opinion. No live request was made.
- 578 unique ranks span 1–674. The first 510 are continuous. Only 68 of 511–674 are present. Never infer who occupies the 96 gaps or assign every omission rank 675. The archived table alone cannot distinguish editorial omissions from incomplete extraction.
- FantasyPros dynasty has zero rows and null dates. The separate MLB Top 100 is prospect-only, with no reliable publication date in the loaded data. Neither supplies a second overall ranking. The November 1, 2026 Fantrax import is a league performance export. Its ranks are historical. Legacy player currentRank is an intermediate catalog input.
- Require source family, as-of date, import date, format, universe, club, role and stable IDs where supplied on future snapshots. Check the archived source table against the parsed extended ranks before changing the importer.

## Missing valuations

The [ledger](trade-results.md) matches every missing asset to an MLB ID and a single 2026 Fantrax export row by ID and role. 40 have direct catalog links, 9 reviewed links and 13 no catalog profile. Name and alias normalization found 61 absences and one role conflict. No missing dynasty prices were filled.

1. Ohtani has two UUIDs under MLB 660271. Rank 4 is explicitly DH. His pitching asset has 257 outs in the 2026 restore and an 83.82 Performance score. Seek a dated pitching-only dynasty valuation comparable to the league's split asset rules. Never copy or divide the DH rank.
2. Prioritize established players. 41 missing assets have at least three seasons of matching MLB workload. Examples include Salvador Perez, Zac Gallen, Carlos Correa, J.T. Realmuto and Michael Wacha. Verify omissions with another dated overall dynasty list and review name, club and role collisions manually. Wilson and Elmer Rodriguez and Noble and Max Meyer illustrate why surname and club alone are unsafe.
3. 57 have a 2023–26 observation and 52 have 2026 workload. 50 have 2026 export scores. Darvish, Musgrove and Steele have recorded zero scores and no 2026 workload, so their 2026 production weight is zero. Of 12 without a score, seven have some MLB history. Wilson Rodriguez, Kruz Schoolcraft, Lucas Ramirez, Noble Meyer and Tink Hence have no matching line in the restore. No sample is not a negative scouting report.
4. Preserve unpriced selections. Display coverage and suppress market grades on either side if incomplete. If another source becomes available, measure overlap by role and rank range before mapping scales. Do not convert a prospect-only list to overall ranks. No blanket age, scarcity or injury bonus.

## Approved roster rule

Price every asset once. Market net for each side is incoming value minus outgoing value. Picks have value and consume zero present slots. A roster cost belongs only to the owner who must make a cut. It never reduces the counterparty's outgoing price or credits the other team.

For each legal eligibility group after any verified moves, compute **cuts required = max(0, incoming players − outgoing players − usable openings)**. Resolve shared eligibility once. An IL opening cannot automatically absorb an active player. Use the snapshot's statuses as context and require confirmed limits or a declared scenario. The contract distinguishes a 30-player all-player cutdown from a 30-player auction limit excluding IL and minors, plus seven minor spots. These rules alone cannot establish trade-time eligibility. Eight teams have 30 active plus reserve, two have 29. Avoid inferring capacity from 35–42 total assets.

|Case|Market effect|Owner-only consequence|
|---|---|---|
|Picks only or one player each plus picks|Price all assets|No extra player in the same slot group|
|Uneven trade with verified room|Full prices|Zero cut cost|
|Unknown room or eligibility|Full prices|Show extra count and mark cost unknown|
|Full roster|Full prices|Require distinct retained, eligible players designated for release|
|Unrated cut or incomplete cut list|Full prices|Owner net unavailable until resolved|

Owner net = market net − sum of confirmed cut prices on the same scale. It can be negative. Never floor the player value, assume a free-agent pickup, or charge a median. A cut must belong to that owner and be outside the trade. No real drops. Keep the interface compact with an optional roster-space disclosure. Show separate roster notes for position and preset needs without altering either grade.

- Trout for Alvarez and Schlittler at today's prices gives BTA +117.12 before cuts. With one opening it stays +117.12. If BTA designates Dustin May at 28.91 for a required cut, owner net becomes +88.21. If the cut is unpriced Michael Wacha, owner net remains unknown. Dixon's market net stays −117.12.
- Trout for Dixon's hypothetical first gives BTA −0.43 and Dixon +0.43. An open slot costs Dixon zero. A required Bryce Elder cut at 30.75 would leave Dixon −30.32 personally. The old median turned Trout's 45.43 into 4.11 and gave BTA +40.89.
- Legacy deductions reverse the direction of trades 2, 10, 23, 26 and 29 relative to raw prices. That alone warrants separate treatment. The worksheet tests a single verified eligibility group, including a partial opening on a three-for-one. Automated eligibility across groups awaits authoritative rules.

## Price experiment

E = round(100 / sqrt(1 + (overall rank − 1)/25)). For 2026/25/24 let recency be .6/.3/.1 and reliability be min(1, AB/500, or the corresponding pitching fraction IP/150 for starters and IP/60 otherwise). Use outs divided by three for IP. Missing scores or zero sample have zero weight. For clarity, use exactly one denominator per asset and year.

**X = E + w × Σ(recency × reliability × (season score − E))**

**Price = round to cents of 100 × (X/100)^e**. No rank yields no price. Absent history leaves X at E. Keep historical scores visible independently. No second weighted MLB profile, trend, risk or fit adjustment. A modest w reduces potential overlap with expert knowledge without claiming the overlap is measurable.

For this controlled experiment, apply the same curve to incumbent rounded pick estimates including their existing team multipliers. This isolates the formula from pick policy. The earlier worksheet used neutral bases, so the pick comparisons differ. For actual adoption, prefer verified draft position or neutral same-round estimates over undocumented team premiums. Review pick calibration separately.

The grid crosses exponents 1, 1.2, 1.4, 1.6 and 1.8 with historical caps 0%, 10%, 15%, 20% and 30%. e=1 and w=30% reproduce all 397 incumbent prices including nulls. 28 complete scenarios yield 700 priced comparisons. The other two remain incomplete across all settings. All players on each side belong to one team, with distinct counterparties. Picks are hypothetical.

|Exponent / weight|Mean absolute shift vs raw|Direction changes|Within 5%|Over 50%|
|---|---:|---:|---:|---:|
|1 / 30%|0|0|11|3|
|1.2 / 30%|3.40|0|10|3|
|1.2 / 20%|4.89|3|7|3|
|1.4 / 20%|7.62|5|6|3|
|1.6 / 15%|10.57|6|2|5|

At 1.2 / 20%, Soto's advantage over Raleigh plus Rafaela grows from 4.36 to 24.41, compared with 48.02 at 1.6 / 15%. The prospect package in trade 10 changes direction across the grid. The original proposal magnifies differences enough to warrant caution. The 1.2 / 30% control preserves all directions in this sample. The 20% alternative reduces production overlap but changes three directions (2, 23, 29). Those are Trout for a first, Rasmussen plus Mize for Alvarez and Trout plus Painter plus May for Schlittler. Each is within four points on the 1.2 / 20% scale. These are sensitivity tests on selected trades, without ground truth. Before choosing weights, have managers assess held-out trades blind, stratify by role, age, picks and package size, and compare agreement and stability across dated snapshots. No optimality claim.

## Approved market grades

Use absolute raw market net divided by the larger package. Apply upper bounds inclusively on unrounded ratios. No grade with missing prices, empty packages or a maximum under one point. A close deal earns both sides a strong result. These bands describe acquired value only, without predicting future production.

|Gap up to|Larger return|Smaller return|
|---:|---|---|
|5%|A−|A−|
|10%|A−|B+|
|15%|A|B|
|20%|A|B−|
|25%|A|C+|
|30%|A|C|
|35%|A+|C−|
|40%|A+|D+|
|45%|A+|D|
|50%|A+|D−|
|Above 50%|A+|F|

For trades that switch direction across plausible settings, show a sensitivity warning alongside the provisional grade. The worksheet uses the exact candidate bands. Sensitivity warnings are a future research idea. No alternative prices are calculated in the preview. A pair of zero totals has no grade. A rated zero against a positive total is a 100% difference. In Performance mode these bands describe the historical score difference only. Owner impact is available only in Dynasty Value.

## Local verification

All 30 scenarios ran against the restored observation. 28 returned market grades and two correctly withheld them. The market gap for BTA is 117.12 / 162.55 = 72.05%, A+ versus F. Browser checks covered single and multiple drops, missing prices, duplicate prevention, clearing assumptions after edits, keyboard selection, fallback and mobile widths. All 106 frontend tests and the production build passed.

[Desktop](deal.png) · [Mobile packages](builder.png) · [Mobile verdict](verdict.png) · [Owner impact](impact.png)

## Reproduction

Run `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/reports/trade-study.mjs 18086` with the December 16 restored API bound only to loopback. It prints the ledger and sensitivity tables and checks slot and grade cases. Require a zero exit before saving the output as UTF-8. No provider data is fetched. The separate workload appendix includes its read-only SQL.
