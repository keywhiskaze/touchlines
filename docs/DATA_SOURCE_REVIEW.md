# External Football Data Source Review

Review date: 2026-12-21

This review identifies candidate sources for expanding league structures and match calendars. It does **not** approve any source as a complete player database, nor does it mean the source files have already been imported into TouchLines.

## Candidate: OpenFootball Europe

- Repository: https://github.com/openfootball/europe
- Declared repository license: CC0-1.0.
- Scope: community-maintained fixtures and results for multiple European leagues.
- The repository includes Turkey's Süper Lig and 1. Lig among its listed competitions, alongside Portugal, Netherlands, Greece, Switzerland, Czech Republic, Scotland, France, and other leagues.
- A 2026/27 Turkey Süper Lig Football.TXT file is present in the repository.

Use: candidate for league/club discovery and fixture-calendar imports after a season-by-season data quality review.

Caution: do not assume the fixture file is an official federation schedule. Check team naming, competition format, dates, postponements, match results, and anomalies before importing. The 2026/27 sample needs manual verification before production use.

## Candidate: OpenFootball World

- Repository: https://github.com/openfootball/world
- Declared repository license: CC0-1.0.
- Scope includes selected competitions in North America, Asia, Africa, the Pacific, and the Middle East, including MLS, Liga MX, J.League, Chinese Super League, A-League, Egypt, Morocco, Algeria, Nigeria, and Israel.

Use: candidate for extending geographic competition coverage. Availability varies by country and season; a country being listed does not mean every tier or current season is complete.

## Candidate: OpenFootball football.json

- Repository: https://github.com/openfootball/football.json
- Declared repository license: CC0-1.0.
- Provides selected league fixtures and results in JSON. The repository currently has a 2026/27 folder with selected top-tier competitions and England's Championship.
- The repository README describes an automated daily update of the latest season's JSON files from upstream Football.TXT sources.

Use: candidate for fixture/result import where the exact competition and season are present.

Caution: this is not a comprehensive player roster or player-attribute source. Do not use fixture data as proof of player identity, current club registration, player ratings, or contract status.

## Not approved as a permanent offline source: football-data.org API

The service offers competition, match, team, squad, lineup, and statistics endpoints, but its published terms restrict continued use/reference of data after subscription cancellation and separately identify third-party rights in graphics and photos.

Use: do not build the permanent offline database from this API unless the project obtains and records a contract that explicitly permits the intended storage, redistribution, and commercial use.

## Player database policy

No comprehensive, verified, redistributable real-player attribute database has been approved in this review. OpenFootball's reviewed repositories primarily supply competition and match data, not a complete player scouting database.

Until player-data rights are secured:
- Generate original fictional players and attributes for clubs that lack licensed player records.
- Never create disguised copies of real players by changing a few letters in their names.
- Keep player photos, real names, likenesses, club crests, kits, and sponsor marks as separate rights-review items.
- Preserve an explicit per-record data status: verified, partial, estimated, or fictional.

## Import gate

A competition may be imported only after:
1. The exact season file is present.
2. The repository license and source attribution are recorded.
3. The competition structure and club list are checked against a reliable current source.
4. Fixtures pass date, round, home/away, duplicate, and team-count validation.
5. Any pre-filled results are independently checked before being treated as historical facts.
6. Missing data remains missing; it is not silently fabricated.

The candidate sources above are suitable for building an import pipeline, not for claiming complete world coverage.
