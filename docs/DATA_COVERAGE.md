# Bundled football data coverage

This is an inventory of the data currently present in the repository, not a claim of worldwide coverage. The inventory is checked by `bun run data:validate` in CI.

## Verified repository inventory

- Country metadata records: 6 (England, France, Germany, Italy, Spain, Brazil).
- League records in `src/example_data/leagueData.json`: 8.
- Squad JSON files: 156.
- League folders represented by squad files:
  - England: Premier League (20 clubs)
  - Germany: Bundesliga (18 clubs)
  - France: Ligue 1 (18 clubs)
  - Spain: La Liga (20 clubs)
  - Italy: Serie A (20 clubs)
  - Brazil: Série A (20 clubs), Série B (20 clubs), Série C (20 clubs)
- European league records are labelled 2024–25; Brazilian league records are labelled 2025.
- The small `src/example_data/players.json` fixture is a 24-player example dataset, not the complete player database.

## Important limitations

- This bundle does not currently contain every country, every federation, every professional/amateur division, or every national team.
- It does not contain a complete historical archive for every supported competition.
- A league record or a squad folder does not prove that every player registration, staff member, contract, injury, transfer, or historical result is complete and verified.
- Existing database-card totals are not a substitute for an inventory of the actual bundled files. Treat the underlying data files as authoritative until the metadata is audited.

## Expansion policy

New data batches must include:
1. Source URL and retrieval date.
2. License/permission and redistribution status.
3. Season and competition scope.
4. Stable IDs for countries, federations, competitions, clubs, and players.
5. Squad/fixture completeness checks.
6. Provenance for player names, ages, positions, and ratings.
7. Explicit unknown values instead of invented history or attributes.

Real-player identity, image, badge, and competition branding rights must be reviewed separately. A dataset being publicly downloadable does not automatically grant redistribution or commercial-use rights.
