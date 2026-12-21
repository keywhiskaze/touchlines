import { resolve } from "node:path";

export const DATA_DIR = new URL("../Data", import.meta.url).pathname;
export const DEFAULT_DATABASE_ID = "touchlines-legacy-sample";

export interface DatabaseCatalogEntry {
  id: string;
  name: string;
  version: string;
  playable: boolean;
  dataStatus?: string;
}

export async function listDatabaseCatalog(): Promise<DatabaseCatalogEntry[]> {
  const file = Bun.file(resolve(DATA_DIR, "databases.json"));
  if (!(await file.exists())) return [];
  return await file.json() as DatabaseCatalogEntry[];
}

/**
 * Resolve a selected database to its immutable data-pack directory.
 * The legacy sample lives at the historical Data root; additional packs live
 * under Data/databases/<id> and must carry their own leagueData/countries/squads.
 */
export async function resolveDatabaseDataDir(databaseId?: string): Promise<string> {
  const id = databaseId ?? DEFAULT_DATABASE_ID;
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(id)) {
    throw new Error("Invalid database ID");
  }
  const catalog = await listDatabaseCatalog();
  const entry = catalog.find((database) => database.id === id);
  if (!entry || !entry.playable) {
    throw new Error("Selected football database is not available");
  }

  const root = id === DEFAULT_DATABASE_ID
    ? DATA_DIR
    : resolve(DATA_DIR, "databases", id);
  const required = ["leagueData.json", "countries.json", "squads"];
  for (const name of required) {
    if (!(await Bun.file(resolve(root, name)).exists())) {
      throw new Error(`Database pack is incomplete: missing ${name}`);
    }
  }
  return root;
}
