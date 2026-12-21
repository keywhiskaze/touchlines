import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { db } from "@/backend/db";
import {
  WorldError,
  createWorld,
  createWorldInvite,
  joinWorldWithInvite,
  assignWorldClub,
  setWorldStatus,
  advanceWorldDate,
  getWorldForMember,
  listWorldsForUser,
  listWorldEvents,
  createWorldSnapshot,
  getLatestWorldSnapshot,
  getWorldSaveIdForMember,
} from "@/backend/WorldService";

const userIds = [randomUUID(), randomUUID(), randomUUID()];
const worldIds: string[] = [];
const saveIds: string[] = [];

function createTestSave(userId: string): string {
  const saveId = randomUUID();
  saveIds.push(saveId);
  db.prepare("INSERT INTO saves (save_id, user_id, created_at) VALUES (?, ?, ?)").run(
    saveId, userId, Date.now(),
  );
  return saveId;
}

function createTestWorld(name: string, ownerUserId: string) {
  return createWorld({
    name,
    ownerUserId,
    startDate: "2026-07-01",
    saveId: createTestSave(ownerUserId),
  });
}

beforeAll(() => {
  const insert = db.prepare(
    "INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)",
  );
  userIds.forEach((id, index) => {
    insert.run(id, `world-test-${id}@example.invalid`, Date.now() + index);
  });
});

afterAll(() => {
  const removeWorld = db.prepare("DELETE FROM worlds WHERE world_id = ?");
  worldIds.forEach((id) => removeWorld.run(id));
  const removeSave = db.prepare("DELETE FROM saves WHERE save_id = ?");
  saveIds.forEach((id) => removeSave.run(id));
  const removeUser = db.prepare("DELETE FROM users WHERE id = ?");
  userIds.forEach((id) => removeUser.run(id));
});

describe("shared world service", () => {
  test("links the shared world to its career save for members only", () => {
    const world = createTestWorld("Save Link", userIds[0]!);
    worldIds.push(world.id);
    const invite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      role: "observer",
    });
    joinWorldWithInvite(invite.token, userIds[1]!);
    expect(typeof getWorldSaveIdForMember(world.id, userIds[0]!)).toBe("string");
    expect(typeof getWorldSaveIdForMember(world.id, userIds[1]!)).toBe("string");
    expect(getWorldSaveIdForMember(world.id, userIds[2]!)).toBeNull();
  });


  test("cannot create a world from another user's save", () => {
    const someoneElsesSave = createTestSave(userIds[1]!);
    expect(() => createWorld({
      name: "Unauthorized Save",
      ownerUserId: userIds[0]!,
      startDate: "2026-07-01",
      saveId: someoneElsesSave,
    })).toThrow(WorldError);
  });


  test("creates a private lobby owned by the creator", () => {
    const world = createTestWorld("Test World", userIds[0]!);
    worldIds.push(world.id);
    expect(world.status).toBe("lobby");
    expect(world.revision).toBe(0);
    expect(world.role).toBe("owner");
    expect(world.memberCount).toBe(1);
    expect(listWorldsForUser(userIds[0]!).map((item) => item.id)).toContain(world.id);
    expect(getWorldForMember(world.id, userIds[1]!)).toBeNull();
  });

  test("rejects impossible calendar dates", () => {
    expect(() => createWorld({
      name: "Invalid Date",
      ownerUserId: userIds[0]!,
      startDate: "2026-02-31",
      saveId: createTestSave(userIds[0]!),
    })).toThrow(WorldError);
  });

  test("invites a manager and does not consume a use for a repeated join", () => {
    const world = createTestWorld("Invite Test", userIds[0]!);
    worldIds.push(world.id);
    const invite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      maxUses: 1,
    });
    const joined = joinWorldWithInvite(invite.token, userIds[1]!);
    expect(joined.role).toBe("manager");
    expect(joined.memberCount).toBe(2);
    expect(joinWorldWithInvite(invite.token, userIds[1]!).memberCount).toBe(2);
    expect(() => joinWorldWithInvite(invite.token, userIds[2]!)).toThrow(WorldError);
  });

  test("only one manager can control a club in the same world", async () => {
    const world = createTestWorld("Club Assignment", userIds[0]!);
    worldIds.push(world.id);
    const invite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      maxUses: 2,
    });
    joinWorldWithInvite(invite.token, userIds[1]!);
    joinWorldWithInvite(invite.token, userIds[2]!);
    const savedSquad = (await import("@/backend/SaveService")).saveService;
    const validClubId = (await savedSquad.getAllSquads(
      getWorldSaveIdForMember(world.id, userIds[0]!)!,
    ))[0]!.id;
    expect((await assignWorldClub({
      worldId: world.id,
      userId: userIds[1]!,
      clubId: validClubId,
    })).clubId).toBe(validClubId);
    await expect(assignWorldClub({
      worldId: world.id,
      userId: userIds[2]!,
      clubId: validClubId,
    })).rejects.toThrow();
  });

  test("uses revision checks and idempotency for world clock advances", async () => {
    const world = createTestWorld("Clock Test", userIds[0]!);
    worldIds.push(world.id);
    const clockSaveId = getWorldSaveIdForMember(world.id, userIds[0]!)!;
    const clockClubId = (await (await import("@/backend/SaveService")).saveService.getAllSquads(clockSaveId))[0]!.id;
    await assignWorldClub({ worldId: world.id, userId: userIds[0]!, clubId: clockClubId });
    const active = setWorldStatus({
      worldId: world.id,
      actorUserId: userIds[0]!,
      status: "active",
      expectedRevision: 0,
    });
    expect(active.revision).toBe(1);
    const advanced = advanceWorldDate({
      worldId: world.id,
      actorUserId: userIds[0]!,
      expectedRevision: 1,
      nextDate: "2026-07-02",
      idempotencyKey: "advance-2026-07-02",
    });
    expect(advanced.currentDate).toBe("2026-07-02");
    expect(advanced.revision).toBe(2);
    const replay = advanceWorldDate({
      worldId: world.id,
      actorUserId: userIds[0]!,
      expectedRevision: 1,
      nextDate: "2026-07-02",
      idempotencyKey: "advance-2026-07-02",
    });
    expect(replay.revision).toBe(2);
    expect(() => advanceWorldDate({
      worldId: world.id,
      actorUserId: userIds[0]!,
      expectedRevision: 1,
      nextDate: "2026-07-03",
      idempotencyKey: "advance-stale",
    })).toThrow(WorldError);
    const events = db.prepare(
      "SELECT event_type AS eventType FROM world_events WHERE world_id = ? ORDER BY sequence",
    ).all(world.id) as { eventType: string }[];
    expect(events.map((event) => event.eventType)).toEqual([
      "world.status_changed",
      "world.date_advanced",
    ]);
  });

  test("non-owners cannot change shared world status", () => {
    const world = createTestWorld("Permission Test", userIds[0]!);
    worldIds.push(world.id);
    const invite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      role: "observer",
    });
    joinWorldWithInvite(invite.token, userIds[1]!);
    expect(() => setWorldStatus({
      worldId: world.id,
      actorUserId: userIds[1]!,
      status: "active",
      expectedRevision: 0,
    })).toThrow(WorldError);
  });
  test("replays events by sequence and restricts snapshots to the owner", async () => {
    const world = createTestWorld("Replay Test", userIds[0]!);
    worldIds.push(world.id);
    const invite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      role: "observer",
    });
    joinWorldWithInvite(invite.token, userIds[1]!);
    const replaySaveId = getWorldSaveIdForMember(world.id, userIds[0]!)!;
    const replayClubId = (await (await import("@/backend/SaveService")).saveService.getAllSquads(replaySaveId))[0]!.id;
    await assignWorldClub({ worldId: world.id, userId: userIds[0]!, clubId: replayClubId });
    setWorldStatus({
      worldId: world.id,
      actorUserId: userIds[0]!,
      status: "active",
      expectedRevision: 0,
    });
    advanceWorldDate({
      worldId: world.id,
      actorUserId: userIds[0]!,
      expectedRevision: 1,
      nextDate: "2026-07-02",
      idempotencyKey: "replay-advance",
    });

    const firstPage = listWorldEvents({
      worldId: world.id,
      userId: userIds[1]!,
      afterSequence: 0,
      limit: 1,
    });
    expect(firstPage).toHaveLength(1);
    expect(firstPage[0]!.sequence).toBe(1);
    const secondPage = listWorldEvents({
      worldId: world.id,
      userId: userIds[1]!,
      afterSequence: firstPage[0]!.sequence,
    });
    expect(secondPage).toHaveLength(1);
    expect(secondPage[0]!.sequence).toBe(2);

    expect(() => createWorldSnapshot({
      worldId: world.id,
      actorUserId: userIds[1]!,
      sequence: 2,
      snapshot: { currentDate: "2026-07-02" },
    })).toThrow(WorldError);
    createWorldSnapshot({
      worldId: world.id,
      actorUserId: userIds[0]!,
      sequence: 2,
      snapshot: { currentDate: "2026-07-02", standings: [] },
    });
    expect(getLatestWorldSnapshot(world.id, userIds[1]!)).toEqual(
      expect.objectContaining({
        sequence: 2,
        snapshot: { currentDate: "2026-07-02", standings: [] },
      }),
    );
  });

});
