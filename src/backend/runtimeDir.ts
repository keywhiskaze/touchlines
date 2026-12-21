// Root for runtime-writable state — game saves and the auth DB. Kept separate
// from the tracked, read-only game content under src/example_data (leagues,
// squads, logos, formations, and kits). Production sets RUNTIME_DATA_DIR to a
// persistent volume; local development defaults to src/Data.
export const RUNTIME_DATA_DIR =
  process.env.RUNTIME_DATA_DIR?.trim() || new URL("../Data", import.meta.url).pathname;
