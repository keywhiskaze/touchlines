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
} from "@/backend/WorldService";

const userIds = [randomUUID(), randomUUID(), randomUUID()];
const worldIds: string[] = [];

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
  const removeUser = db.prepare("DELETE FROM users WHERE id = ?");
  userIds.forEach((id) => removeUser.run(id));
});

describe("shared world service", () => {
  test("creates a private lobby owned by the creator", () => {
    const world = createWorld({
      name: "Test World",
      ownerUserId: userIds[0]!,
      startDate: "2026-07-01",
    });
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
    })).toThrow(WorldError);
  });

  test("invites a manager and does not consume a use for a repeated join", () => {
    const world = createWorld({
      name: "Invite Test",
      ownerUserId: userIds[0]!,
      startDate: "2026-07-01",
    });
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

  test("only one manager can control a club in the same world", () => {
    const world = createWorld({
      name: "Club Assignment",
      ownerUserId: userIds[0]!,
      startDate: "2026-07-01",
    });
    worldIds.push(world.id);
    const invite = createWorldInvite({
      worldId: world.id,
      actorUserId: userIds[0]!,
      maxUses: 2,
    });
    joinWorldWithInvite(invite.token, userIds[1]!);
    joinWorldWithInvite(invite.token, userIds[2]!);
    expect(assignWorldClub({
      worldId: world.id,
      userId: userIds[1]!,
      clubId: "club-alpha",
    }).clubId).toBe("club-alpha");
    expect(() => assignWorldClub({
      worldId: world.id,
      userId: userIds[2]!,
      clubId: "club-alpha",
    })).toThrow();
  });

  test("uses revision checks and idempotency for world clock advances", () => {
    const world = createWorld({
      name: "Clock Test",
      ownerUserId: userIds[0]!,
      startDate: "2026-07-01",
    });
    worldIds.push(world.id);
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
    const world = createWorld({
      name: "Permission Test",
      ownerUserId: userIds[0]!,
      startDate: "2026-07-01",
    });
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
});
