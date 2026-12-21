# Football Data Provenance and Rights Policy

## Non-negotiable rule

TouchLines must not copy Football Manager databases or treat a modified player name as a workaround for database, name, image, club-mark, or likeness rights. The project uses independently assembled data from sources whose terms allow the intended use, or fully fictional data created for the game.

## Current bundled data status

The existing bundled dataset is a legacy sample containing **6 countries, 8 leagues, 156 clubs, and 5,176 player records**. Its European league seasons are 2024/25 and its Brazilian league seasons are 2025. Those figures describe the files present in the repository only; they do not prove that the world database is complete, current, officially licensed, or accurate. All 5,176 player records currently have unique IDs and every listed club has a squad file, but the underlying names, attributes, and redistribution rights still require an audit.

The source and redistribution rights for every legacy player, club, competition, logo, and attribute record still need an audit. Until a record has verified provenance, its rights status must remain **unverified**. Do not market the bundled sample as an official or complete worldwide database.

Run `bun run data:coverage` to count the actual country, league, club, and player records in the bundled files. The command deliberately reads the files rather than relying on hard-coded marketing numbers.

## Required metadata for every imported dataset

Each dataset release must record:
- Stable dataset ID and semantic version.
- Source publisher and exact source URL or downloadable release identifier.
- Source season and geographic/competition scope.
- Retrieval date and last verification date.
- License name, license URL, attribution text, and redistribution/modification permissions.
- Any restrictions on commercial use, player identity, images, club marks, or derivative databases.
- Transformations applied during import.
- Importer version and a checksum/manifest for the imported files.
- Confidence and known gaps, including missing squads, incomplete player attributes, and uncertain historical records.

A dataset without this metadata is not approved for production distribution.

## Import pipeline rules

1. Accept only original project data, properly licensed open data, or data with explicit permission for the intended distribution.
2. Preserve the source's attribution and license requirements.
3. Normalize countries, federations, competitions, seasons, clubs, squads, players, staff, fixtures, and registration rules to stable internal IDs.
4. Keep source identifiers in separate provenance fields; never use a source ID as proof of permission.
5. Validate duplicate IDs, duplicate player identities, invalid ages/positions/attributes, missing squad files, invalid dates, and broken league/club references.
6. Keep historical seasons separate. Do not fill missing historical records with invented results or pretend current squads existed in past seasons.
7. Store an explicit data confidence state: verified, partial, estimated, or fictional.
8. Do not silently blend data from different seasons or incompatible sources.

## Player and club data

- Real-player names, biographies, photos, likenesses, and detailed attributes require a rights review appropriate to the intended use.
- If the project cannot secure rights, use genuinely fictional player identities and independently generated attributes. Do not create thinly disguised copies of real players.
- Club names, crests, kits, league logos, sponsor marks, and stadium names must each be reviewed separately.
- A public API or a downloadable file is not automatically free for commercial redistribution.

## Release gate

A dataset may be included in a public release only after its source, license, attribution, permitted uses, and transformation history have been reviewed and documented. When rights are unclear, exclude the affected asset/data or replace it with original fictional content.
