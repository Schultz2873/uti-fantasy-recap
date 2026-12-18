# Trade Analyzer | Quantity and quality review

December 18, 2026 · Offline proposal only · [Full worksheet](consolidation-results.md)

**Decision requested** — Review a package score with exponent 1.6 alongside 1.4, keeping current individual prices and historical production weights. No production or UI changes. The exercise tests how the formulas behave. It cannot establish fair market prices without independent manager judgments or completed trades.

## Reproduction

The production calculation sums every rated asset's full price. On the isolated December 16 V5 restore, the December 15 observation gives Gunnarrhea Kyle Teel (22.40), Noah Schultz (23.43), Kody Clemens (34.90) and Lawrence Butler (35.05). Dixon Cider has Cam Schlittler (83.09). The checked-out grading and pricing code matches the published main revision 33516f49. No production query was needed. The local roster date is distinct from the current live observation.

The four prices sum to 115.78. Dixon receives 32.69 more points than it sends. Dividing by 115.78 gives 28.23%, which means C for Gunnarrhea and A for Dixon. This follows from constant marginal value. A fourth player adds the full standalone price even when the buyer might struggle to use all four. Neither roster fit nor a cut penalty enters the calculation.

## Experimental controls

The [original 30 cases](../../scripts/reports/trade-cases.mjs) and 20 new consolidation cases use actual sending teams. Of 50, two lack a required rating and remain incomplete. The model gets only individual values and, for replacement, roles. Names and teams select the fixtures. Tests validate ownership, uniqueness, reverse-side symmetry, additive parity, order independence and the original Trout regression. Every method keeps the approved percentage bands. Each owner's net equals value received minus value sent.

The incumbent D includes the existing expert anchor and historical adjustment capped at 30%. It stays fixed throughout. The prior 15% and 20% experiments changed a second variable. Their numbers should not be mixed into this comparison. All calculations below are provisional dynasty comparisons. Past-performance mode, category projections, roster fit and actual cut costs have no effect. No unknown is converted to zero.

### A. Reprice each asset and add

For e in {1, 1.2, 1.4, 1.6, 1.8}, transform each price to 100 × (D/100)^e, round to cents and sum. Use the same transformation on the current pick estimates for like units. This makes higher-priced players relatively scarcer. It also magnifies gaps in simple one-for-one deals. At 1.6, 10 of 17 priced one-for-one grade pairs change.

### B. Apply a power to the package and keep the existing scale

**P(e) = (Σ Dᵢ^e)^(1/e)**, rounded once to cents. This is the Lp norm of the package. Every positive asset increases the total. An individual retains its current price. With the same exponent, this orders packages like method A before rounding, while compressing percentage gaps. Ignoring rounding, the example crosses equality near e = 1.3235. Neither the threshold nor any named trade is encoded into the formula.

|Exponent|Four-player package|Schlittler|Gunnarrhea net|Grades Gunnarrhea / Dixon|
|---:|---:|---:|---:|---|
|1.0|115.78|83.09|−32.69|C / A|
|1.2|92.30|83.09|−9.21|B+ / A−|
|1.4|78.59|83.09|+4.50|A− / B+|
|1.6|69.74|83.09|+13.35|A / B−|
|1.8|63.61|83.09|+19.48|A / C+|

At 1.6, two equal players need about 53.88 each to match Schlittler. Four need about 34.94 each. Under addition, four need only 20.77 each. This threshold changes with the target's value. There is no fixed bonus for receiving fewer players.

### C. Value above replacement

Use a separate role-specific diagnostic. For each player, compute 100 × max(0, D − R) / (100 − R), then sum rounded contributions. This keeps 100 at the top. R is the 5th, 10th or 20th best eligible catalog price for the role. Count only locally listed free agents with an MLB ID, ranked production, positive 2026 sample and no rostered MLB-ID/role match. This leaves 54 hitters and 30 pitchers. These are proxies with incomplete coverage, not a verified waiver pool. Picks have no active role and retain their existing estimate for this sensitivity check, so mixed pick comparisons are particularly uncertain.

The tenth-player floors are 31.91 for hitters and 31.46 for pitchers. Teel and Schultz each contribute zero surplus, Clemens and Butler contribute 9.00 combined, and Schlittler contributes 75.33. The result is A+/F. Across the roster the same rule assigns zero surplus to 57 of 335 rated assets. Burnes versus May and Painter becomes ungradable because both surplus totals are zero. Using the fifth or twentieth candidate still yields A+/F in the four-for-one example. The approach penalizes prospects without resolving whether the apparent replacements are actually available. Do not use this as the overall grade.

## Evidence for the recommendation

Over 412,983 generated combinations across six price bands and package sizes, each same-team bundle was compared with every opposing asset worth at least 80. These are stress tests, not independent samples or estimates of how often managers actually trade. Each bundle win below requires a gap greater than 5% of the larger package. The ranges use original prices.

|Package|Comparisons|Additive|Root 1.2|Root 1.4|Root 1.6|Root 1.8|
|---|---:|---:|---:|---:|---:|---:|
|Four players each 20 to <40|272,923|100.00%|91.43%|34.34%|2.45%|0.00%|
|Three each 40 to <60|35,816|100.00%|100.00%|94.03%|68.05%|36.72%|
|Two each 60 to <80|1,248|100.00%|100.00%|99.84%|94.95%|84.13%|

1.2 leaves most depth inflation in place. 1.4 is the milder candidate if managers prize depth. 1.6 distinguishes four depth pieces from two strong assets. At 1.8, even the strongest depth bundles in this sample never cleared the 5% margin. At 1.6 two 40–59.99 players clear the margin only 1.33% of the time, a reason to test whether the elite premium is too strong.

|Trade, left sender first|Current grades|Root 1.6 grades|Left net at 1.6|
|---|---|---|---:|
|Trout vs Alvarez + Schlittler|A+ / F|A+ / F|+79.93|
|Henderson + Woo vs Schlittler|D / A+|C+ / A|−25.71|
|King + Glasnow + Peralta vs Schlittler|D+ / A+|A− / A−|−2.60|
|Soto vs Raleigh + Rafaela|A− / A−|C / A|−25.33|
|Bonemer + Holliday vs De Vries|B− / A|A− / B+|+4.38|
|2027 BTA first vs Dixon second + third|B / A|C− / A+|−17.03|

## Limits and safeguards

The root method changes grades in 29 of 48 priced cases. It discounts multiple picks too, although picks can be retained without consuming roster spots. Ask managers to evaluate pick-heavy, prospect and depth trades separately. Splitting a deal into independent offers may give different results. A package score is not an accounting balance. If approved, show nominal sum, formula and effective package score in the existing collapsed details. Keep the player's standalone price visible and make clear why the total differs from the sum.

Dixon would receive three additional players in the example. There is no automatic 41.32 deduction, assumed cut or offsetting credit. Keep separately identified drop consequences on the original additive owner ledger for transparency. Do not apply both a scarcity and a replacement adjustment to the same grade. Review 1.4 versus 1.6 on held-out, blinded manager assessments before activation.

## Repeat locally

Run `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/reports/consolidation-study.mjs 18086` from the frontend checkout with the restored V5 API on loopback. The script prints the [worksheet](consolidation-results.md) in UTF-8. Require exit code zero. The original study still produces the same report. No frontend application module imports these reports.
