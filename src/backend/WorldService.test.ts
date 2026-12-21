import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { db } from "@/backend/db";
import { FileSystemDAL } from "@/backend/dal/FileSystemDAL";
import type { Squad } from "@/types/playerTypes";
import type { SaveMeta } from "@/backend/SaveService";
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
  getWorldMemberTactics,
  saveWorldMemberTactics,
  getWorldMemberTraining,
  saveWorldMemberTraining,
  getWorldTrainingByClub,
  listWorldInbox,
  countUnreadWorldInbox,
  markWorldInboxMessageRead,
} from "@/backend/WorldService";

const userIds = [randomUUID(), randomUUID(), randomUUID()];
const worldIds: string[] = [];
const saveIds: string[] = [];
const worldSaveIds: string[] = [];

const testDal = new FileSystemDAL();

async function createTestSave(userId: string): Promise<string> {
  const saveId = randomUUID();
  saveIds.push(saveId);
  db.prepare("INSERT INTO saves (save_id, user_id, created_at) VALUES (?, ?, ?)").run(
    saveId, userId, Date.now(),
  );
  const meta: SaveMeta = {
    id: saveId,
    name: "Test career",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    leagueSlug: "test_league",
    leagueName: "Test League",
    clubId: "club-alpha",
    clubName: "Club Alpha",
    clubColors: ["#111111", "#eeeeee"],
    currentDate: "2026-07-01",
  };
  await testDal.writeMeta(meta);
  await Promise.all([
    testDal.writeSquad(saveId, "test_league", "club-alpha", {
      id: "club-alpha", slug: "club-alpha", name: "Club Alpha", players: [],
    } as unknown as Squad),
    testDal.writeSquad(saveId, "test_league", "club-beta", {
      id: "club-beta", slug: "club-beta", name: "Club Beta", players: [],
    } as unknown as Squad),
  ]);
  return saveId;
}

async function createTestWorld(name: string, ownerUserId: string) {
  const world = await createWorld({
    name,
    ownerUserId,
    startDate: "2026-07-01",
    saveId: await createTestSave(ownerUserId),
  });
  const worldSaveId = getWorldSaveIdForMember(world.id, ownerUserId);
  if (worldSaveId) worldSaveIds.push(worldSaveId);
  return world;
}

beforeAll(() => {
  const insert = db.prepare(
    "INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)",
  );
  userIds.forEach((id, index) => {
    insert.run(id, `world-test-${id}@example.invalid`, Date.now() + index);
  });
});

afterAll(async () => {
  const removeWorld = db.prepare("DELETE FROM worlds WHERE world_id = ?");
  worldIds.forEach((id) => removeWorld.run(id));
  const removeSave = db.prepare("DELETE FROM saves WHERE save_id = ?");
  for (const id of [...saveIds, ...worldSaveIds]) {
    await testDal.deleteSave(id);
    removeSave.run(id);
  }
  const removeUser = db.prepare("DELETE FROM users WHERE id = ?");
  userIds.forEach((id) => removeUser.run(id));
});

describe("shared world service", () => {
  test("stores tactics separately for each manager and blocks observers", async () => {
    const world = await createTestWorld("Tactics World", userIds[0]!);
    worldIds.push(world.id);
    const managerInvite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      role: "manager",
    });
    const observerInvite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      role: "observer",
    });
    joinWorldWithInvite(managerInvite.token, userIds[1]!);
    joinWorldWithInvite(observerInvite.token, userIds[2]!);
    await assignWorldClub({ worldId: world.id, userId: userIds[0]!, clubId: "club-alpha" });
    await assignWorldClub({ worldId: world.id, userId: userIds[1]!, clubId: "club-beta" });

    const ownerTactics = {
      formation: "4-3-3",
      tactical_style: "high_press" as const,
      lineup: ["owner-player-1"],
    };
    const managerTactics = {
      formation: "4-4-2",
      tactical_style: "possession" as const,
      lineup: ["manager-player-1"],
    };
    expect(saveWorldMemberTactics({
      worldId: world.id, userId: userIds[0]!, tactics: ownerTactics,
    })).toEqual(ownerTactics);
    expect(saveWorldMemberTactics({
      worldId: world.id, userId: userIds[1]!, tactics: managerTactics,
    })).toEqual(managerTactics);
    expect(getWorldMemberTactics(world.id, userIds[0]!)).toEqual(ownerTactics);
    expect(getWorldMemberTactics(world.id, userIds[1]!)).toEqual(managerTactics);
    expect(() => getWorldMemberTactics(world.id, userIds[2]!)).toThrow(WorldError);
    expect(() => saveWorldMemberTactics({
      worldId: world.id,
      userId: userIds[2]!,
      tactics: managerTactics,
    })).toThrow(WorldError);
  });


  test("links the shared world to its career save for members only", async () => {
    const world = await createTestWorld("Save Link", userIds[0]!);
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


  test("cannot create a world from another user's save", async () => {
    const someoneElsesSave = await createTestSave(userIds[1]!);
    await expect(createWorld({
      name: "Unauthorized Save",
      ownerUserId: userIds[0]!,
      startDate: "2026-07-01",
      saveId: someoneElsesSave,
    })).rejects.toThrow(WorldError);
  });


  test("creates a private lobby owned by the creator", async () => {
    const world = await createTestWorld("Test World", userIds[0]!);
    worldIds.push(world.id);
    expect(world.status).toBe("lobby");
    expect(world.revision).toBe(0);
    expect(world.role).toBe("owner");
    expect(world.memberCount).toBe(1);
    expect(world.clubId).toBe("club-alpha");
    expect(listWorldsForUser(userIds[0]!).map((item) => item.id)).toContain(world.id);
    expect(getWorldForMember(world.id, userIds[1]!)).toBeNull();
  });

  test("keeps the world owner on the source career club", async () => {
    const world = await createTestWorld("Owner Club Rule", userIds[0]!);
    worldIds.push(world.id);
    await expect(assignWorldClub({
      worldId: world.id,
      userId: userIds[0]!,
      clubId: "club-beta",
    })).rejects.toThrow(WorldError);
  });

  test("rejects impossible calendar dates", async () => {
    const saveId = await createTestSave(userIds[0]!);
    await expect(createWorld({
      name: "Invalid Date",
      ownerUserId: userIds[0]!,
      startDate: "2026-02-31",
      saveId,
    })).rejects.toThrow(WorldError);
  });

  test("invites a manager and does not consume a use for a repeated join", async () => {
    const world = await createTestWorld("Invite Test", userIds[0]!);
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
    const world = await createTestWorld("Club Assignment", userIds[0]!);
    worldIds.push(world.id);
    const invite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      maxUses: 2,
    });
    joinWorldWithInvite(invite.token, userIds[1]!);
    joinWorldWithInvite(invite.token, userIds[2]!);
    const validClubId = "club-beta";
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

  test("stores training settings separately for each manager's club", async () => {
    const world = await createTestWorld("Training Policies", userIds[0]!);
    worldIds.push(world.id);
    expect(getWorldMemberTraining(world.id, userIds[0]!)).toEqual({
      intensity: "normal",
      minEnergyToTrain: 85,
    });

    const invite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      maxUses: 1,
    });
    joinWorldWithInvite(invite.token, userIds[1]!);
    await assignWorldClub({ worldId: world.id, userId: userIds[1]!, clubId: "club-beta" });

    saveWorldMemberTraining({
      worldId: world.id,
      userId: userIds[0]!,
      settings: { intensity: "heavy", minEnergyToTrain: 70 },
    });
    saveWorldMemberTraining({
      worldId: world.id,
      userId: userIds[1]!,
      settings: { intensity: "light", minEnergyToTrain: 92 },
    });

    expect(getWorldMemberTraining(world.id, userIds[0]!)).toEqual({
      intensity: "heavy",
      minEnergyToTrain: 70,
    });
    expect(getWorldTrainingByClub(world.id)).toEqual({
      "club-alpha": { intensity: "heavy", minEnergyToTrain: 70 },
      "club-beta": { intensity: "light", minEnergyToTrain: 92 },
    });
  });

  test("uses revision checks and idempotency for world clock advances", async () => {
    const world = await createTestWorld("Clock Test", userIds[0]!);
    worldIds.push(world.id);
    await assignWorldClub({ worldId: world.id, userId: userIds[0]!, clubId: "club-alpha" });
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

  test("keeps inbox messages private to each world member and supports read state", async () => {
    const world = await createTestWorld("Inbox Privacy", userIds[0]!);
    worldIds.push(world.id);
    const invite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      role: "manager",
    });
    joinWorldWithInvite(invite.token, userIds[1]!);
    await assignWorldClub({ worldId: world.id, userId: userIds[1]!, clubId: "club-beta" });

    db.prepare(
      `INSERT INTO world_member_inbox
        (message_id, world_id, user_id, date, category, subject, preview, payload_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      "private-inbox-entry", world.id, userIds[0]!, "2026-07-01",
      "world_update", "Daily digest", "One match simulated", JSON.stringify({ matchCount: 1 }), Date.now(),
    );

    expect(listWorldInbox({ worldId: world.id, userId: userIds[0]! })).toHaveLength(1);
    expect(countUnreadWorldInbox(world.id, userIds[0]!)).toBe(1);
    expect(listWorldInbox({ worldId: world.id, userId: userIds[1]! })).toHaveLength(0);
    expect(() => listWorldInbox({ worldId: world.id, userId: userIds[2]! })).toThrow(WorldError);
    expect(markWorldInboxMessageRead({
      worldId: world.id, userId: userIds[1]!, messageId: "private-inbox-entry",
    })).toBe(false);
    expect(markWorldInboxMessageRead({
      worldId: world.id, userId: userIds[0]!, messageId: "private-inbox-entry",
    })).toBe(true);
    expect(listWorldInbox({ worldId: world.id, userId: userIds[0]! })[0]?.read).toBe(true);
    expect(countUnreadWorldInbox(world.id, userIds[0]!)).toBe(0);
    expect(listWorldInbox({ worldId: world.id, userId: userIds[0]!, unreadOnly: true })).toHaveLength(0);
  });

  test("non-owners cannot change shared world status", async () => {
    const world = await createTestWorld("Permission Test", userIds[0]!);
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
    const world = await createTestWorld("Replay Test", userIds[0]!);
    worldIds.push(world.id);
    const invite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      role: "observer",
    });
    joinWorldWithInvite(invite.token, userIds[1]!);
    await assignWorldClub({ worldId: world.id, userId: userIds[0]!, clubId: "club-alpha" });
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
