# Draft pick calibration study

Local review only. Run node scripts/reports/consolidation-study.mjs 18086 --picks against the December 16 restore.

Keep round centers at 45, 28, 18, 10 and 6. Multiply by 1 + spread × (11 − slot) / 9 using the 2027 homepage order, assuming the same original order each round. These are hypothetical picks. Ownership transfers and eligibility of eventual selections are unverified.

|2027 original slot|Current first|10%|15%|20%|
|---|---:|---:|---:|---:|
|1 BTA Boyz|53|49.5|51.75|54|
|2 You Don't Know Bo|50|48.5|50.25|52|
|3 Mactown MacDaddies|47|47.5|48.75|50|
|4 Me So Heorny|43|46.5|47.25|48|
|5 BB's Bold Team|39|45.5|45.75|46|
|6 Dixon Cider|45|44.5|44.25|44|
|7 John's Super Team|45|43.5|42.75|42|
|8 This Is Mizerable|49|42.5|41.25|40|
|9 Gunnarrhea|50|41.5|39.75|38|
|10 Goodyear Gila Monsters|41|40.5|38.25|36|

### Pick trades from the 50 scenarios

First team market net and both grades using the local 1.6 package model. Picks occupy no slots.

|Trade|Current|Flat|10%|15%|20%|
|---|---|---|---|---|---|
|Mike Trout vs Dixon Cider:1|-0.43 A−/A−|-0.43 A−/A−|-0.93 A−/A−|-1.18 A−/A−|-1.43 A−/A−|
|BTA Boyz:1 vs Dixon Cider:2 + Dixon Cider:3|-17.03 C−/A+|-9.03 C+/A|-13.93 C/A|-16.38 C−/A+|-18.82 C−/A+|
|BTA Boyz:2 vs Dixon Cider:2|-5 B−/A|0 A−/A−|-3.11 B/A|-4.67 B/A|-6.22 B−/A|
|Mike Trout + BTA Boyz:2 vs Cal Raleigh|-13.44 C+/A|-10.09 B−/A|-11.94 C+/A|-12.89 C+/A|-13.86 C+/A|
|Gerrit Cole + BTA Boyz:1 vs Cam Schlittler|9.25 A/B|15.68 A/B−|12.1 A/B|10.28 A/B|8.43 A/B|
|Dixon Cider:1 vs Ethan Holliday|-11 C+/A|-11 C+/A|-10.5 C+/A|-10.25 C+/A|-10 C+/A|
|Paul Skenes vs Kyle Teel + Noah Schultz + Lawrence Butler + Gunnarrhea:1|-3.35 A−/A−|-7.04 B+/A−|-9.55 B/A|-10.77 B/A|-11.98 B/A|

### Unknown 2028 order

- 0% delay discount gives rounds 1–5 values of 45, 28, 18, 10, 6.
- 10% delay discount gives rounds 1–5 values of 40.5, 25.2, 16.2, 9, 5.4.
- 20% delay discount gives rounds 1–5 values of 36, 22.4, 14.4, 8, 4.8.

Use 10% as a conservative trial and keep future rounds neutral until the order is known. This preserves round centers without carrying team strength assumptions forward. No completed trade prices or linked draft outcomes were used. The spread, delay discount and round centers still need validation against those records.
