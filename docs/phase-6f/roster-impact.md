# Local 1.6 roster impact preview

[Desktop](impact-sch.png) · [Mobile](impact-mobile.png) · [Override](impact-cuts.png) · [Full roster](impact-inventory.png)

Only the local API configuration sets rosterImpactPreview. The Angular preview applies the 1.6 norm to Dynasty Value packages, including hypothetical picks. Individual values, historical Performance and production settings remain unchanged. No transactions are submitted. A static roster cannot establish verified ownership or status for this feature.

## Facts and assumptions

The [league contract](../../src/pages/league-contract/league-contract-page.html#L80) distinguishes pre-draft cuts (30 total including minors and IL), the auction (30 excluding minors and IL), and seven minor slots. Call-ups, MLB injury designations and reinstatements can require movement. The snapshot identifies assigned status, player, team, role and position. It contains no authoritative trade-time capacity, eligible destination list, release locks or evidence that a player can still occupy IL or minors.

The commissioner confirmed a fixed 30-player regular roster and immediate cuts for any excess after a trade. Active and reserve count together. Retained minor and IL assignments remain separate. Incoming players from those pools need a confirmed placement. The seven minor slots follow the contract. The commissioner confirmed six IL spots. Each pool must comply immediately. Unused IL or minor spots never expand the regular roster. The preview cannot verify promotions or release locks.

For each team, remove outgoing asset UUIDs and add incoming UUIDs to their confirmed pools. Picks occupy no spots. For each pool, openings equal max(0, limit − original count). Immediate cuts equal max(0, post-trade count − limit), including any remaining prior excess. Unplaced assets make this a lower bound. Adjusted value stays pending until placements, required capacity and enough eligible cuts are confirmed.

## How to review a trade

1. Choose both teams and packages. Market grades appear above the roster summary.
2. Expand the roster review. Verify incoming destinations independently for each team.
3. Where a pool exceeds its limit, mark only players whose eligibility for release has been checked. No player is pre-authorized. Incoming, outgoing, unrated and wrong-pool assets cannot be recommended. Missing values stay unknown.
4. Suggestions protect Top 100 links, prospect tiers, minors and scarce or unknown positional coverage. Within the same protection level, lower standalone price comes first, then greater minimum depth and weaker prospect rank. Recompute backup counts after each choice. Position labels describe available evidence, not legal lineup assignments. Use the override control to prefer another confirmed eligible player. Changing the trade resets the plans.
5. Review the full before/after membership, movement labels, positional changes and coverage. Unpriced roster members remain listed. Only a completely rated roster gets a full score. A separately labeled subset score excludes missing values.

## Consistent scale

For a group G, P(G) = (Σ Dᵢ^1.6)^(1/1.6), rounded to cents. For received I, sent O and unique selected drops C, market net = P(I) − P(O). Incremental cost = P(O ∪ C) − P(O). Owner net = P(I) − P(O ∪ C). The cost enters once. No median deduction or cost to the other owner. A full-roster score is contextual and excludes picks. It is not added to the owner net. The nonlinearity means these figures do not generally equal a difference of full roster scores.

## Restored database checks

December 15 snapshot in the isolated December 16 V5 restore. The following release permissions were simulated for UI testing only.

- Teel, Schultz, Clemens and Butler for Schlittler. Gunnarrhea goes from 35 to 32 total, 30 to 27 regular. Dixon goes from 42 to 45 total, 30 to 33 regular. Dixon's market net is −13.35. Confirming Elder, Seymour, Rogers and Bradish as available in this test scenario produces three suggestions and an owner net of −45.31. Overriding with Bradish yields −46.04. Market grades remain A and B−.
- Trout for Alvarez and Schlittler. BTA moves from 40 to 41 total. Its +79.93 market result becomes +67.19 with a confirmed May cut. Removing one incoming player restores the 30-player count and clears the cut. Dixon moves from 42 to 41. Grades remain A+ and F.
- The restored 50-case worksheet verifies 100 owner assessments. Unit tests cover picks, prospects, scarce positions, open spots, multiple cuts, split roles, IL, minors, unknown eligibility, invalid ownership and missing ratings. Chrome tests covered the local database, overrides, mobile layout, menu and mode changes, static fallback and empty/error responses.

Before publication, verify IL and minor placement eligibility, and player-level drop permissions. No automatic release authority is inferred from the simulation.
