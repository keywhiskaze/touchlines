import { describe, expect, test } from "bun:test";
import { DEFAULT_DATABASE_ID, listDatabaseCatalog, resolveDatabaseDataDir } from "@/backend/DatabaseRegistry";

describe("database registry", () => {
  test("lists only the playable bundled database and resolves its data pack", async () => {
    const catalog = await listDatabaseCatalog();
    expect(catalog.some((entry) => entry.id === DEFAULT_DATABASE_ID && entry.playable)).toBe(true);
    const path = await resolveDatabaseDataDir(DEFAULT_DATABASE_ID);
    expect(path.endsWith("/example_data")).toBe(true);
  });

  test("rejects path traversal and unavailable database IDs", async () => {
    await expect(resolveDatabaseDataDir("../../secrets")).rejects.toThrow();
    await expect(resolveDatabaseDataDir("not-a-real-database")).rejects.toThrow();
  });
});
