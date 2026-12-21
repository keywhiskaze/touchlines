import { resolve } from "node:path";

type StandingClub = { squadId: string; name: string };
type League = {
  slug: string;
  name: string;
  country: string;
  season: string;
  standings: StandingClub[];
};
type SquadFile = { players?: Array<{ id?: string; name?: string }> };

const root = resolve(import.meta.dir, "../src/example_data");
const leagues = await Bun.file(resolve(root, "leagueData.json")).json() as League[];
const seenPlayerIds = new Set<string>();
const countrySet = new Set<string>();
let totalClubs = 0;
let totalPlayers = 0;
let missingSquads = 0;
let emptySquads = 0;
let duplicatePlayerIds = 0;

console.log("TOUCHLINES DATA COVERAGE");
console.log("========================");
console.log("Country | League | Season | Clubs | Player records | Avg players/club");

for (const league of leagues) {
  countrySet.add(league.country);
  let leaguePlayers = 0;
  let leagueClubs = 0;

  for (const club of league.standings ?? []) {
    totalClubs++;
    const path = resolve(root, "squads", league.slug, `${club.squadId}.json`);
    const file = Bun.file(path);
    if (!(await file.exists())) {
      missingSquads++;
      continue;
    }

    const squad = await file.json() as SquadFile;
    const players = Array.isArray(squad.players) ? squad.players : [];
    if (players.length === 0) emptySquads++;
    leagueClubs++;
    leaguePlayers += players.length;
    totalPlayers += players.length;

    for (const player of players) {
      if (!player.id) continue;
      if (seenPlayerIds.has(player.id)) duplicatePlayerIds++;
      else seenPlayerIds.add(player.id);
    }
  }

  const average = leagueClubs ? (leaguePlayers / leagueClubs).toFixed(1) : "0.0";
  console.log(`${league.country} | ${league.name} | ${league.season} | ${league.standings?.length ?? 0} | ${leaguePlayers} | ${average}`);
}

console.log("");
console.log(`Countries: ${countrySet.size}`);
console.log(`Leagues: ${leagues.length}`);
console.log(`Clubs listed: ${totalClubs}`);
console.log(`Player records: ${totalPlayers}`);
console.log(`Unique player IDs: ${seenPlayerIds.size}`);
console.log(`Missing squad files: ${missingSquads}`);
console.log(`Empty squads: ${emptySquads}`);
console.log(`Duplicate player IDs: ${duplicatePlayerIds}`);
console.log("");
console.log("Note: this counts records in the bundled sample only. It does not certify real-world accuracy, licensing, or complete league coverage.");
