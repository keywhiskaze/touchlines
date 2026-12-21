import { resolve } from "node:path";

type StandingClub = { squadId: string; slug: string; name: string; country?: string; logo?: string };
type League = { slug: string; name: string; country: string; season: string; standings: StandingClub[] };
type SquadPlayer = { id: string; name: string; age: number; squadId: string; positions: string[]; stats: Record<string, number> };
type Squad = { id: string; slug: string; name: string; country: string; logo: string; players: SquadPlayer[] };

const root = resolve(import.meta.dir, "../src/example_data");
const leagues = await Bun.file(resolve(root, "leagueData.json")).json() as League[];
const countries = await Bun.file(resolve(root, "countries.json")).json() as Record<string, unknown>;
const databaseCatalog = await Bun.file(resolve(root, "databases.json")).json() as Array<{
  id: string;
  playable: boolean;
  countries: number;
  playableCountries: number;
  leagues: number;
  playableLeagues: number;
  players: number;
  dataStatus?: string;
}>;
const sourceManifest = await Bun.file(resolve(root, "data_sources.json")).json() as {
  version: number;
  status: string;
  sources: Array<{
    id: string;
    repository: string | null;
    license: string;
    scope: string[];
    productionStatus: string;
    notes: string;
  }>;
};
const errors: string[] = [];

if (sourceManifest.version !== 1 || !Array.isArray(sourceManifest.sources) || sourceManifest.sources.length === 0) {
  errors.push("data_sources.json: missing or invalid source manifest");
} else {
  const sourceIds = new Set<string>();
  for (const source of sourceManifest.sources) {
    if (!source.id || sourceIds.has(source.id)) {
      errors.push(`data_sources.json: missing or duplicate source id ${source.id}`);
    }
    sourceIds.add(source.id);
    if (!source.license || !Array.isArray(source.scope) || source.scope.length === 0) {
      errors.push(`data_sources.json: ${source.id} is missing license or scope metadata`);
    }
    if (!source.productionStatus || !source.notes) {
      errors.push(`data_sources.json: ${source.id} is missing status or review notes`);
    }
    if (source.license === "unknown" && source.productionStatus === "approved") {
      errors.push(`data_sources.json: ${source.id} cannot be approved with an unknown license`);
    }
  }
}
const seenPlayers = new Map<string, string>();
let clubCount = 0;
let playerCount = 0;

for (const league of leagues) {
  if (!league.slug || !league.name || !league.country || !league.season) {
    errors.push(`League record has missing identity fields: ${JSON.stringify(league)}`);
    continue;
  }
  if (!Array.isArray(league.standings) || league.standings.length === 0) {
    errors.push(`${league.slug}: no club standings`);
    continue;
  }

  for (const club of league.standings) {
    clubCount++;
    const squadPath = resolve(root, "squads", league.slug, `${club.squadId}.json`);
    const logoPath =
      club.logo && !/^https?:\/\//i.test(club.logo)
        ? resolve(root, club.logo)
        : null;

    if (!(await Bun.file(squadPath).exists())) {
      errors.push(`${league.slug}/${club.squadId}: missing squad file`);
      continue;
    }
    if (logoPath && !(await Bun.file(logoPath).exists())) {
      errors.push(`${league.slug}/${club.squadId}: missing local logo ${club.logo}`);
    }
    if (club.logo && /^https?:\/\//i.test(club.logo)) {
      try {
        const url = new URL(club.logo);
        if (url.protocol !== "https:") {
          errors.push(`${league.slug}/${club.squadId}: remote logo must use HTTPS`);
        }
      } catch {
        errors.push(`${league.slug}/${club.squadId}: invalid remote logo URL`);
      }
    }

    let squad: Squad;
    try {
      squad = await Bun.file(squadPath).json() as Squad;
    } catch {
      errors.push(`${league.slug}/${club.squadId}: invalid JSON`);
      continue;
    }

    if (String(squad.id) !== String(club.squadId)) {
      errors.push(`${league.slug}/${club.squadId}: squad id does not match standings`);
    }
    if (squad.slug !== club.slug) {
      errors.push(`${league.slug}/${club.squadId}: squad slug does not match standings`);
    }
    if (squad.country !== league.country) {
      errors.push(`${league.slug}/${club.squadId}: country mismatch (${squad.country} vs ${league.country})`);
    }
    if (!Array.isArray(squad.players) || squad.players.length === 0) {
      errors.push(`${league.slug}/${club.squadId}: no players`);
      continue;
    }

    for (const player of squad.players) {
      playerCount++;
      if (!player.id || !player.name) errors.push(`${league.slug}/${club.squadId}: player missing id/name`);
      if (String(player.squadId) !== String(club.squadId)) {
        errors.push(`${league.slug}/${club.squadId}: player ${player.id} has wrong squadId`);
      }
      if (!Number.isFinite(player.age) || player.age < 14 || player.age > 60) {
        errors.push(`${league.slug}/${club.squadId}: player ${player.id} has invalid age ${player.age}`);
      }
      if (!Array.isArray(player.positions) || player.positions.length === 0) {
        errors.push(`${league.slug}/${club.squadId}: player ${player.id} has no position`);
      }
      for (const [attribute, value] of Object.entries(player.stats ?? {})) {
        if (!Number.isFinite(value) || value < 0 || value > 10) {
          errors.push(`${league.slug}/${club.squadId}: player ${player.id} has out-of-range ${attribute}=${value}`);
        }
      }
      const previous = seenPlayers.get(player.id);
      if (previous) errors.push(`duplicate player id ${player.id}: ${previous} and ${league.slug}/${club.squadId}`);
      else seenPlayers.set(player.id, `${league.slug}/${club.squadId}`);
    }
  }
}

for (const league of leagues) {
  if (!countries[league.country]) errors.push(`${league.slug}: country ${league.country} missing from countries.json`);
}

const playableDatabase = databaseCatalog.find((database) => database.playable);
if (!playableDatabase) {
  errors.push("databases.json: no playable database is configured");
} else {
  if (playableDatabase.countries !== Object.keys(countries).length) {
    errors.push(`databases.json: countries count ${playableDatabase.countries} does not match ${Object.keys(countries).length}`);
  }
  if (playableDatabase.playableCountries !== Object.keys(countries).length) {
    errors.push("databases.json: playableCountries does not match the bundled country list");
  }
  if (playableDatabase.leagues !== leagues.length || playableDatabase.playableLeagues !== leagues.length) {
    errors.push("databases.json: league counts do not match leagueData.json");
  }
  if (playableDatabase.players !== playerCount) {
    errors.push(`databases.json: player count ${playableDatabase.players} does not match ${playerCount}`);
  }
  if (playableDatabase.dataStatus !== "legacy_unverified") {
    errors.push("databases.json: legacy sample must remain explicitly marked legacy_unverified until its rights audit is complete");
  }
}

console.log(`World data inventory: ${Object.keys(countries).length} countries, ${leagues.length} leagues, ${clubCount} clubs, ${playerCount} player records.`);
if (errors.length) {
  console.error(`\nFound ${errors.length} data issue(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log("World data validation passed.");
