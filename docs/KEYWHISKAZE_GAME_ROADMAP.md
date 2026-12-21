# Keywhiskaze Football Manager — Implementation Roadmap

This document tracks the first implementation phases for the Keywhiskaze fork of TouchLines. It separates working code from planned systems; a roadmap item is not a claim that the feature already exists.

## Current foundation

- Local-first career entry: the email sign-in gate is bypassed in this fork.
- A stable local player identity is created in SQLite so the existing save-ownership model can continue to work.
- Turkish is the default detected language and is selectable in Settings; English and Brazilian Portuguese remain available.
- Turkish locale now covers every key in the English locale, with tests for key parity, array/object shape, and interpolation placeholders.
- Shared-world backend foundation: SQLite world/member/invite/event/snapshot tables, role checks, hashed invitations, unique club assignment, independent career-save cloning, revision-checked world clock, idempotent advances, event catch-up, and snapshot reads.
- A responsive shared-world lobby page supports world creation, invite joining, manager invitations, and club selection.
- Shared-world day advance now runs the existing server-side daily career pipeline against a buffered save: fixtures, match results, standings, training/rest, transfer-market tick, day logs, and season rollover for leagues in that save.
- Shared-world day advances use a per-world lease lock, revision checks, idempotency keys, and a recoverable save-date checkpoint.
- Managers can open a world dashboard with their own club squad, league standings, fixtures/results, and a financial snapshot through member-scoped API endpoints.
- The world dashboard supports manual starting-XI selection (up to 11), formation, tactical style, training intensity, and minimum fitness threshold.
- Shared-world event updates are streamed to connected clients with resumable Server-Sent Events; an in-process event hub avoids per-client database polling, while SQLite supplies durable reconnect catch-up.
- Each manager has a private world inbox with unread counts and mark-as-read actions. Daily world digests are written atomically with the shared-world revision and use deterministic IDs to prevent duplicate notifications on retries.
- An automated two-manager simulation test creates one shared world, assigns two different clubs, advances one shared day, and verifies both managers see the same date/revision and receive one idempotent daily inbox digest.
- A `data:coverage` script reports the current bundled inventory: 6 countries, 8 leagues, 156 clubs, and 5,176 player records. A separate policy documents source, license, attribution, and player/club rights checks.
- The selectable database catalog was corrected to describe only the actual legacy sample and is explicitly marked `legacy_unverified`; CI checks its counts against the underlying data.
- Database selection now resolves to a real data-pack directory. The legacy sample uses `src/example_data`; additional playable packs can live under `src/example_data/databases/<database-id>` with their own `leagueData.json`, `countries.json`, and `squads/`.
- New-career country, league, and club lists are loaded from the selected pack; the save creator copies that pack's squads and creates calendars for every listed league, using country-specific schedule rules when configured and a deterministic season-date fallback for new competitions.
- Each human manager's saved formation, lineup, and tactical style are passed into the headless match simulation for their club. The world dashboard can edit and save these per-manager tactics.
- Each manager can independently set training intensity (light/normal/heavy) and minimum fitness required to train; the shared daily training pass applies those settings to the correct club.
- A Turkish locale has been started for the main menu, settings, navigation, squad, leagues, transfers, and match labels.
- Live match controls support pause/resume and selectable simulation speeds: 0.5x, 1x, 2x, 4x, and 8x.
- The match engine already models two 45-minute halves (90 in-game minutes) and a half-time phase. The current default is accelerated: 150 real seconds per half at 1x, not 45 minutes of wall-clock time.

## Workstream A — Turkish localization

1. Translate every key in `src/i18n/locales/en.json`, preserving interpolation placeholders and nested key names.
2. Audit every visible screen for hard-coded English strings.
3. Add locale parity tests so missing Turkish keys are caught before release.
4. Keep club, player, competition, and personal names in their proper names rather than machine-translating them.

## Workstream B — Football database expansion

The current bundled sample is not a worldwide database. It includes a limited set of countries/leagues and a collection of club squads. Do not pad the database with invented clubs, player names, ratings, or historical results.

1. Define a normalized import format for countries, federations, competitions, clubs, seasons, fixtures, squads, players, staff, and registration rules.
2. Add provenance, source date, data license, and confidence metadata to every imported dataset.
3. Add a validation pipeline for duplicate IDs, missing clubs, invalid squad positions, broken competition references, and impossible dates.
4. Expand country and league coverage in licensed/open-data batches, beginning with a few fully verified countries before scaling globally.
5. Preserve the ability to start a career from a supported historical season without fabricating missing historical data.

## Workstream C — Match engine

- The existing engine already has a first half, half-time, second half, full-time, a 45-minute clock per half, tactical adjustments, substitutions, player energy, and match statistics.
- The match clock is game time. Simulation speed controls how quickly that clock advances in real time.
- Next improvements: stoppage-time rules, extra time and penalties for knockout ties, configurable match presentation pace, referee events, injuries, and persistent match events.
- The engine must continue to produce a valid 90-minute match when accelerated or paused. Speed controls must not alter match outcomes by skipping simulation ticks.

## Workstream D — Two-manager multiplayer

The server-authoritative shared-world foundation and first daily simulation slice are implemented. The remaining work below extends it toward a complete two-manager experience.

### Target experience
- Two human managers can control different clubs in the same competition/world.
- Both managers see the same fixtures, results, transfers, injuries, standings, and world date.
- Each manager controls only their own club and permissions.
- Either manager can be online or offline; their decisions are stored and applied when the shared world advances.
- One player's pause must not freeze the shared world for the other player.

### Required technical layers
1. Accounts and secure authentication for multiplayer only; local offline careers remain available without accounts.
2. World, manager, club ownership, membership, and permission records.
3. Server-authoritative world clock and deterministic event queue.
4. Atomic transfer/contract/lineup operations to prevent conflicting edits.
5. WebSocket or server-sent event updates for live notifications; reconnect and catch-up support.
6. Turn/advance rules so one participant cannot hold the world hostage.
7. Invitations, private leagues, public worlds, moderation, backups, and anti-cheat validation.

### Acceptance tests
- Two managers can create or join one world and select different clubs.
- Both receive the same completed fixture result and league table.
- A manager cannot edit another club's tactics, squad, finances, or contracts.
- A disconnected manager can reconnect and receive all missed world events.
- A manager's local pause does not stop the shared world.
- Simultaneous transfer offers and player registrations resolve consistently on the server.

## Release gates

A feature is not marked complete until it has:
- TypeScript/build checks passing,
- relevant automated tests,
- a manual browser check on desktop and mobile layouts,
- a migration/backup plan when persistent data changes,
- and documentation describing any remaining limitations.

## Explicit non-goals for the first foundation pass

- Do not claim worldwide league coverage until the underlying club/player/competition data is present and validated.
- Do not claim online multiplayer until two independent authenticated clients can share and safely advance one world.
- Do not claim a 90-minute real-world wait; the match engine currently uses a 90-minute in-game clock with accelerated real-time playback.
