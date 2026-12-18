# Historical workload for assets missing dynasty prices

December 16 V5 restore. Same-role regular season observations only. Hitters use plate appearances and pitchers use outs. A dash means no matching row in this restore. Keep these exposure counts separate from export scores and dynasty value.

|Player|MLB ID|Unit|2023|2024|2025|2026|
|---|---:|---|---:|---:|---:|---:|
|Shohei Ohtani-P|660271|outs|396|—|141|257|
|Eduardo Rodriguez|593958|outs|458|150|463|569|
|Dylan Lee|669276|outs|71|179|205|201|
|Steven Okert|595345|outs|176|106|215|203|
|Kevin Kelly|687330|outs|201|212|119|221|
|Rico Garcia|670329|outs|35|—|103|201|
|Erik Sabrowski|681870|outs|—|38|88|145|
|Michael Wacha|608379|outs|403|500|518|602|
|Robert Suarez|663158|outs|83|195|209|102|
|Walbert Urena|700712|outs|—|—|—|445|
|Bradgley Rodriguez|699134|outs|—|—|23|222|
|Gregory Soto|642397|outs|181|159|181|201|
|Brayan Rocchio|677587|PA|86|442|383|592|
|Tyler Rogers|643511|outs|222|211|232|213|
|Justin Martinez|679885|outs|30|218|46|40|
|Javier Sanoja|691594|PA|—|36|342|490|
|Cade Horton|690990|outs|—|—|354|22|
|Brandon Young|687064|outs|—|—|173|470|
|Nick Pivetta|601713|outs|428|437|545|104|
|Jeff Hoffman|656546|outs|157|199|204|198|
|Jason Adam|592094|outs|163|221|196|103|
|Clay Holmes|605280|outs|189|189|497|304|
|Alex McFarlane|686934|outs|—|—|—|57|
|Salvador Perez|521692|PA|580|652|641|627|
|Tristan Peters|671976|PA|—|—|12|491|
|Ryan OHearn|656811|PA|368|494|544|451|
|Zac Thornton|804267|outs|—|—|—|253|
|Carson Kelly|608348|PA|151|313|421|425|
|Davis Martin|663436|outs|—|150|428|438|
|Gavin Sheets|657757|PA|344|501|545|419|
|Tyler Stephenson|663886|PA|517|515|342|468|
|Keibert Ruiz|660688|PA|562|485|267|354|
|J.T. Realmuto|592663|PA|540|413|550|467|
|Bailey Ober|641927|outs|433|536|439|393|
|Colin Rea|607067|outs|374|503|478|411|
|Troy Johnston|687859|PA|—|—|121|449|
|Ryan Helsley|664854|outs|110|199|168|46|
|Chris Bassitt|605135|outs|600|513|511|306|
|Luke Raley|670042|PA|406|455|219|287|
|Rhett Lowder|695076|outs|—|92|—|400|
|Trevor Story|596115|PA|168|106|654|266|
|Brady Singer|663903|outs|479|539|509|471|
|Carlos Correa|621043|PA|580|367|584|141|
|Thomas Saggese|695336|PA|—|52|295|180|
|Tommy White|695720|PA|—|—|—|195|
|Zac Gallen|668678|outs|630|444|576|316|
|Joshua Kuroda-Grauer|811965|PA|—|—|—|74|
|Yu Darvish|506433|outs|409|245|216|—|
|Joe Musgrove|605397|outs|292|299|—|—|
|Justin Steele|657006|outs|520|404|68|—|
|Wilson Rodriguez|815147|PA|—|—|—|—|
|LuJames Groover|694410|PA|—|—|—|54|
|Tyler Black|672012|PA|—|57|13|28|
|Lance McCullers Jr.|621121|outs|—|—|166|132|
|Nestor Cortes Jr.|641482|outs|190|523|103|—|
|Drew Thorpe|689672|outs|—|133|—|—|
|Kruz Schoolcraft|828244|outs|—|—|—|—|
|Cesar Perdomo|702885|outs|—|—|—|74|
|Joey Wiemer|686894|PA|410|28|61|83|
|Lucas Ramirez|813429|PA|—|—|—|—|
|Noble Meyer|800611|outs|—|—|—|—|
|Tink Hence|693311|outs|—|—|—|—|

Reproduction query for the isolated restore. Match the returned MLB ID **and role** to the asset.

```sql
WITH latest AS (SELECT DISTINCT ON (season) season,id
FROM mlb_stat_observation
WHERE season BETWEEN 2023 AND 2026 AND game_type='R' ORDER BY season,observed_at DESC,imported_at DESC),
stats AS (
SELECT player_id,observation_id,'HITTER' AS role,plate_appearances AS exposure
FROM mlb_batting_total
UNION ALL
SELECT player_id,observation_id,'PITCHER',outs
FROM mlb_pitching_total)
SELECT mlb_id,role,string_agg(season::text||'='||exposure::text,',' ORDER BY season)
FROM stats
JOIN latest ON observation_id=latest.id
JOIN player ON player.id=stats.player_id
WHERE mlb_id IN (660271,593958,669276,595345,687330,670329,681870,608379,663158,700712,699134,642397,677587,643511,679885,691594,690990,687064,601713,656546,592094,605280,686934,521692,671976,656811,804267,608348,663436,657757,663886,660688,592663,641927,607067,687859,664854,605135,670042,695076,596115,663903,621043,695336,695720,668678,811965,506433,605397,657006,815147,694410,672012,621121,641482,689672,828244,702885,686894,813429,800611,693311)
GROUP BY mlb_id,role;
```
