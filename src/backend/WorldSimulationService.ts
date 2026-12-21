import { randomUUID } from "node:crypto";
import { db } from "@/backend/db";
import { SaveService } from "@/backend/SaveService";
import { FileSystemDAL } from "@/backend/dal/FileSystemDAL";
import { BufferingSaveDAL } from "@/backend/dal/BufferingSaveDAL";
import { advanceOneDay } from "@/backend/advanceDay";
import { addOneDay } from "@/Domain/advanceDay/date";
import { WorldError, getWorldTacticsByClub, getWorldTrainingByClub, getWorldManagedClubIds } from "@/backend/WorldService";
import { publishWorldEvent } from "@/backend/WorldEventHub";
import type { PlayedMatchRecording } from "@/Domain/advanceDay/matches";
import { getWorldMemberClub } from "@/backend/WorldService";

interface WorldAdvanceRow {
  saveId: string | null;
  currentDate: string;
  revision: number;
  status: "lobby" | "active" | "paused" | "archived";
  role: "owner" | "manager" | "observer";
}

export interface SharedWorldDayResult {
  worldId: string;
  previousDate: string;
  currentDate: string;
  revision: number;
  matchCount: number;
  eventCount: number;
  recovered: boolean;
  replayed: boolean;
}

const LOCK_LEASE_MS = 30 * 60 * 1000;

function getWorldForAdvance(worldId: string, userId: string): WorldAdvanceRow {
  const row = db.prepare(
    `SELECT w.save_id AS saveId, w."current_date" AS currentDate,
            w.revision, w.status, m.role
     FROM worlds w
     JOIN world_members m ON m.world_id = w.world_id
     WHERE w.world_id = ? AND m.user_id = ?`,
  ).get(worldId, userId) as WorldAdvanceRow | null;
  if (!row) throw new WorldError("World not found", "NOT_FOUND");
  if (row.role === "observer") throw new WorldError("Observers cannot advance the world", "FORBIDDEN");
  if (!row.saveId) throw new WorldError("World career data is missing", "CONFLICT");
  return row;
}

function readExistingResult(worldId: string, idempotencyKey: string): SharedWorldDayResult | null {
  const row = db.prepare(
    `SELECT payload_json AS payloadJson
     FROM world_events
     WHERE world_id = ? AND idempotency_key = ?`,
  ).get(worldId, idempotencyKey) as { payloadJson: string } | null;
  if (!row) return null;
  const payload = JSON.parse(row.payloadJson) as SharedWorldDayResult;
  return { ...payload, replayed: true };
}

function claimLock(worldId: string, token: string): boolean {
  const now = Date.now();
  const result = db.prepare(
    `INSERT INTO world_advance_locks (world_id, token, expires_at, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(world_id) DO UPDATE SET
       token = excluded.token,
       expires_at = excluded.expires_at,
       created_at = excluded.created_at
     WHERE world_advance_locks.expires_at <= ?`,
  ).run(worldId, token, now + LOCK_LEASE_MS, now, now);
  return result.changes === 1;
}

function releaseLock(worldId: string, token: string): void {
  db.prepare("DELETE FROM world_advance_locks WHERE world_id = ? AND token = ?").run(worldId, token);
}

function commitWorldDay(input: {
  worldId: string;
  userId: string;
  token: string;
  expectedRevision: number;
  previousDate: string;
  currentDate: string;
  idempotencyKey: string;
  matchCount: number;
  eventCount: number;
  recovered: boolean;
}): SharedWorldDayResult {
  const now = Date.now();
  const nextRevision = input.expectedRevision + 1;
  const result: SharedWorldDayResult = {
    worldId: input.worldId,
    previousDate: input.previousDate,
    currentDate: input.currentDate,
    revision: nextRevision,
    matchCount: input.matchCount,
    eventCount: input.eventCount,
    recovered: input.recovered,
    replayed: false,
  };

  const commit = db.transaction(() => {
    const lock = db.prepare(
      "SELECT token FROM world_advance_locks WHERE world_id = ?",
    ).get(input.worldId) as { token: string } | null;
    if (!lock || lock.token !== input.token) {
      throw new WorldError("World simulation lock expired; refresh and retry", "CONFLICT");
    }
    const update = db.prepare(
      `UPDATE worlds SET "current_date" = ?, revision = ?, updated_at = ?
       WHERE world_id = ? AND "current_date" = ? AND revision = ? AND status = 'active'`,
    ).run(
      input.currentDate,
      nextRevision,
      now,
      input.worldId,
      input.previousDate,
      input.expectedRevision,
    );
    if (update.changes !== 1) {
      throw new WorldError("World changed while the day was being simulated", "CONFLICT");
    }
    db.prepare(
      `INSERT INTO world_events
        (world_id, sequence, actor_user_id, event_type, payload_json, idempotency_key, created_at)
       VALUES (?, ?, ?, 'world.day_simulated', ?, ?, ?)`,
    ).run(
      input.worldId,
      nextRevision,
      input.userId,
      JSON.stringify(result),
      input.idempotencyKey,
      now,
    );

    // Every manager receives a private, idempotent daily digest. This insert is
    // in the same transaction as the world revision, so retries/recovery cannot
    // create duplicate inbox entries or advance the calendar without the digest.
    const managers = db.prepare(
      `SELECT user_id AS userId FROM world_members
       WHERE world_id = ? AND role IN ('owner', 'manager') AND club_id IS NOT NULL`,
    ).all(input.worldId) as Array<{ userId: string }>;
    const insertInbox = db.prepare(
      `INSERT OR IGNORE INTO world_member_inbox
        (message_id, world_id, user_id, date, category, subject, preview,
         payload_json, read_at, created_at)
       VALUES (?, ?, ?, ?, 'world_update', ?, ?, ?, NULL, ?)`,
    );
    for (const manager of managers) {
      const messageId = `world-day-${nextRevision}-${manager.userId}`;
      insertInbox.run(
        messageId,
        input.worldId,
        manager.userId,
        input.previousDate,
        "Dünya günü tamamlandı",
        `${input.currentDate} tarihine geçildi. ${input.matchCount} maç simüle edildi.`,
        JSON.stringify({
          previousDate: input.previousDate,
          currentDate: input.currentDate,
          matchCount: input.matchCount,
          eventCount: input.eventCount,
          revision: nextRevision,
        }),
        now,
      );
    }
  });
  commit();
  publishWorldEvent(input.worldId, {
    sequence: nextRevision,
    actorUserId: input.userId,
    eventType: "world.day_simulated",
    payload: result,
    idempotencyKey: input.idempotencyKey,
    createdAt: now,
  });
  return result;
}

/**
 * Runs the existing full daily football pipeline against a buffered save.
 * Only one manager can advance a shared world at a time. The save's currentDate
 * is the durable checkpoint: if the process stops after the save flush but before
 * the world event is committed, the next request reconciles that one completed day
 * instead of simulating it twice.
 */
export async function advanceSharedWorldDay(input: {
  worldId: string;
  userId: string;
  expectedRevision: number;
  idempotencyKey: string;
  playedMatch?: PlayedMatchRecording;
}): Promise<SharedWorldDayResult> {
  if (!input.idempotencyKey || input.idempotencyKey.length > 128) {
    throw new WorldError("A valid idempotency key is required", "INVALID_INPUT");
  }

  const replay = readExistingResult(input.worldId, input.idempotencyKey);
  if (replay) return replay;

  const initial = getWorldForAdvance(input.worldId, input.userId);
  if (initial.status !== "active") {
    throw new WorldError("World must be active before its calendar can advance", "CONFLICT");
  }
  if (initial.revision !== input.expectedRevision) {
    throw new WorldError("World changed; refresh and try again", "CONFLICT");
  }

  const token = randomUUID();
  if (!claimLock(input.worldId, token)) {
    throw new WorldError("Another manager is already advancing this world", "CONFLICT");
  }

  try {
    const current = getWorldForAdvance(input.worldId, input.userId);
    if (current.status !== "active" || current.revision !== input.expectedRevision) {
      throw new WorldError("World changed; refresh and try again", "CONFLICT");
    }

    const inner = new FileSystemDAL();
    const readService = new SaveService(inner);
    const saveMeta = await readService.getMeta(current.saveId!);
    if (!saveMeta?.currentDate) {
      throw new WorldError("World career save has no calendar date", "CONFLICT");
    }

    const nextDate = addOneDay(current.currentDate);
    if (saveMeta.currentDate === nextDate) {
      const savedDay = await readService.resolveDayLog(current.saveId!, current.currentDate);
      const dayEvents = savedDay?.events ?? [];
      const matchCount = dayEvents.filter((event) => event.kind === "match").length;
      return commitWorldDay({
        worldId: input.worldId,
        userId: input.userId,
        token,
        expectedRevision: input.expectedRevision,
        previousDate: current.currentDate,
        currentDate: nextDate,
        idempotencyKey: input.idempotencyKey,
        matchCount,
        eventCount: dayEvents.length,
        recovered: true,
      });
    }
    if (saveMeta.currentDate !== current.currentDate) {
      throw new WorldError(
        "The career save date does not match the shared world. Re-sync is required before advancing.",
        "CONFLICT",
      );
    }

    if (input.playedMatch) {
      const member = getWorldMemberClub(input.worldId, input.userId);
      if (!member?.clubId) {
        throw new WorldError("Select your club before submitting a live match", "CONFLICT");
      }
      const todayFixtures = await readService.getFixturesForDate(current.saveId!, current.currentDate);
      const targetFixture = todayFixtures.find(
        (fixture) => fixture.id === input.playedMatch!.fixtureId && !fixture.played,
      );
      if (
        !targetFixture ||
        (targetFixture.home !== member.clubId && targetFixture.away !== member.clubId)
      ) {
        throw new WorldError("The live match does not belong to your club on the current world date", "FORBIDDEN");
      }
    }

    const buffer = new BufferingSaveDAL(inner);
    const bufferedService = new SaveService(buffer);
    const outcome = await advanceOneDay(bufferedService, current.saveId!, input.playedMatch ?? null, {
      preserveCalendarDate: true,
      managerTacticsByClub: getWorldTacticsByClub(input.worldId),
      managerTrainingByClub: getWorldTrainingByClub(input.worldId),
      excludeManagedSquadIds: getWorldManagedClubIds(input.worldId),
    });
    if (!outcome.ok) {
      throw new WorldError(outcome.error, "CONFLICT");
    }

    const simulatedDate = outcome.payload.newDate;
    if (simulatedDate !== nextDate) {
      throw new WorldError("Daily simulation returned an unexpected calendar date", "CONFLICT");
    }

    // Save metadata is written last by the daily pipeline. It acts as the durable
    // checkpoint used to recover safely if the process exits before the DB commit.
    await buffer.flush();

    const dayEvents = Array.isArray(outcome.payload.events) ? outcome.payload.events : [];
    const matchCount = dayEvents.filter(
      (event) => Boolean(event) && typeof event === "object" && (event as { kind?: string }).kind === "match",
    ).length;

    return commitWorldDay({
      worldId: input.worldId,
      userId: input.userId,
      token,
      expectedRevision: input.expectedRevision,
      previousDate: current.currentDate,
      currentDate: nextDate,
      idempotencyKey: input.idempotencyKey,
      matchCount,
      eventCount: dayEvents.length,
      recovered: false,
    });
  } finally {
    releaseLock(input.worldId, token);
  }
}
