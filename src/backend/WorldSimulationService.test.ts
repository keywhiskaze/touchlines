import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { db } from "@/backend/db";
import { SaveService, type SaveMeta } from "@/backend/SaveService";
import { FileSystemDAL } from "@/backend/dal/FileSystemDAL";
import {
  createWorld,
  assignWorldClub,
  setWorldStatus,
  getWorldSaveIdForMember,
  listWorldInbox,
} from "@/backend/WorldService";
import { advanceSharedWorldDay } from "@/backend/WorldSimulationService";
import type { Squad } from "@/types/playerTypes";

const userId = randomUUID();
const saveId = randomUUID();
const worldIds: string[] = [];
const worldSaveIds: string[] = [];
const dal = new FileSystemDAL();
const service = new SaveService(dal);

beforeAll(async () => {
  db.prepare("INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)").run(
    userId, `world-sim-${userId}@example.invalid`, Date.now(),
  );
  db.prepare("INSERT INTO saves (save_id, user_id, created_at) VALUES (?, ?, ?)").run(
    saveId, userId, Date.now(),
  );

  const meta: SaveMeta = {
    id: saveId,
    name: "World simulation test",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    leagueSlug: "test_league",
    leagueName: "Test League",
    clubId: "club-alpha",
    clubName: "Club Alpha",
    clubColors: ["#111111", "#eeeeee"],
    currentDate: "2026-07-01",
    activeLeagues: [],
  };
  await dal.writeMeta(meta);
  const squads: Squad[] = ["club-alpha", "club-beta"].map((id) => ({
    id,
    slug: id,
    leagueSlug: "test_league",
    name: id === "club-alpha" ? "Club Alpha" : "Club Beta",
    colors: ["#111111", "#eeeeee"],
    money: 0,
    players: [],
  }));
  await Promise.all(squads.map((squad) => service.saveSquad(saveId, "test_league", squad.slug!, squad)));
});

afterAll(async () => {
  for (const id of worldIds) db.prepare("DELETE FROM worlds WHERE world_id = ?").run(id);
  for (const id of worldSaveIds) await dal.deleteSave(id);
  await dal.deleteSave(saveId);
  db.prepare("DELETE FROM saves WHERE save_id = ?").run(saveId);
  db.prepare("DELETE FROM users WHERE id = ?").run(userId);
});

describe("shared world daily simulation", () => {
  test("runs the existing daily pipeline once and safely replays the same request", async () => {
    const world = await createWorld({
      name: "Daily Simulation",
      ownerUserId: userId,
      startDate: "2026-07-01",
      saveId,
    });
    worldIds.push(world.id);
    const worldSaveId = getWorldSaveIdForMember(world.id, userId)!;
    worldSaveIds.push(worldSaveId);
    await assignWorldClub({ worldId: world.id, userId, clubId: "club-alpha" });
    setWorldStatus({
      worldId: world.id,
      actorUserId: userId,
      status: "active",
      expectedRevision: 0,
    });

    const first = await advanceSharedWorldDay({
      worldId: world.id,
      userId,
      expectedRevision: 1,
      idempotencyKey: "world-day-2026-07-01",
    });
    expect(first.previousDate).toBe("2026-07-01");
    expect(first.currentDate).toBe("2026-07-02");
    expect(first.revision).toBe(2);
    expect(first.replayed).toBe(false);
    const inboxAfterAdvance = listWorldInbox({ worldId: world.id, userId });
    expect(inboxAfterAdvance).toHaveLength(1);
    expect(inboxAfterAdvance[0]).toMatchObject({
      category: "world_update",
      subject: "Dünya günü tamamlandı",
      read: false,
      payload: { previousDate: "2026-07-01", currentDate: "2026-07-02", revision: 2 },
    });

    const replay = await advanceSharedWorldDay({
      worldId: world.id,
      userId,
      expectedRevision: 1,
      idempotencyKey: "world-day-2026-07-01",
    });
    expect(replay.currentDate).toBe("2026-07-02");
    expect(replay.revision).toBe(2);
    expect(replay.replayed).toBe(true);
    expect(listWorldInbox({ worldId: world.id, userId })).toHaveLength(1);

    const original = await service.getMeta(saveId);
    const persisted = await service.getMeta(worldSaveId);
    expect(original?.currentDate).toBe("2026-07-01");
    expect(persisted?.currentDate).toBe("2026-07-02");
    const events = db.prepare(
      "SELECT event_type AS type FROM world_events WHERE world_id = ?",
    ).all(world.id) as Array<{ type: string }>;
    expect(events.filter((event) => event.type === "world.day_simulated")).toHaveLength(1);
  });
});
