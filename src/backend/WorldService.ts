import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db } from "@/backend/db";
import { saveService } from "@/backend/SaveService";
import { publishWorldEvent } from "@/backend/WorldEventHub";
import type { TacticsSave } from "@/types/tacticsTypes";
import { TACTICAL_STYLE_OPTIONS } from "@/types/tacticsTypes";
import {
  DEFAULT_MIN_ENERGY_TO_TRAIN,
  DEFAULT_TRAINING_INTENSITY,
  type TrainingIntensity,
} from "@/types/developmentTypes";

export type WorldRole = "owner" | "manager" | "observer";
export type WorldStatus = "lobby" | "active" | "paused" | "archived";

export interface WorldSummary {
  id: string;
  name: string;
  ownerUserId: string;
  status: WorldStatus;
  currentDate: string;
  revision: number;
  role: WorldRole;
  clubId: string | null;
  memberCount: number;
  createdAt: number;
  updatedAt: number;
}

interface WorldRow {
  worldId: string;
  name: string;
  ownerUserId: string;
  status: WorldStatus;
  currentDate: string;
  revision: number;
  role: WorldRole;
  clubId: string | null;
  memberCount: number;
  createdAt: number;
  updatedAt: number;
}

export class WorldError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "INVALID_INPUT"
      | "NOT_FOUND"
      | "FORBIDDEN"
      | "CONFLICT"
      | "INVITE_EXPIRED"
      | "INVITE_EXHAUSTED"
      | "INVALID_INVITE",
  ) {
    super(message);
    this.name = "WorldError";
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_INVITE_TTL_MS = 48 * 60 * 60 * 1000;
const MAX_INVITE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function normalizeDate(value: string): string {
  if (!DATE_RE.test(value)) throw new WorldError("Invalid world date", "INVALID_INPUT");
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new WorldError("Invalid world date", "INVALID_INPUT");
  }
  return value;
}

function mapWorld(row: WorldRow): WorldSummary {
  return {
    id: row.worldId,
    name: row.name,
    ownerUserId: row.ownerUserId,
    status: row.status,
    currentDate: row.currentDate,
    revision: row.revision,
    role: row.role,
    clubId: row.clubId,
    memberCount: row.memberCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const MEMBER_SELECT = `
  SELECT
    w.world_id AS worldId,
    w.name AS name,
    w.owner_user_id AS ownerUserId,
    w.status AS status,
    w.current_date AS currentDate,
    w.revision AS revision,
    m.role AS role,
    m.club_id AS clubId,
    (SELECT COUNT(*) FROM world_members members WHERE members.world_id = w.world_id) AS memberCount,
    w.created_at AS createdAt,
    w.updated_at AS updatedAt
  FROM worlds w
  JOIN world_members m ON m.world_id = w.world_id
`;

export async function createWorld(input: {
  name: string;
  ownerUserId: string;
  startDate: string;
  saveId: string;
}): Promise<WorldSummary> {
  const name = input.name.trim();
  if (name.length < 3 || name.length > 48) {
    throw new WorldError("World name must be 3–48 characters", "INVALID_INPUT");
  }
  const startDate = normalizeDate(input.startDate);
  if (!input.ownerUserId || !input.saveId) {
    throw new WorldError("An owned career save is required", "INVALID_INPUT");
  }
  const ownedSave = db.prepare(
    "SELECT 1 AS hit FROM saves WHERE save_id = ? AND user_id = ?",
  ).get(input.saveId, input.ownerUserId);
  if (!ownedSave) throw new WorldError("Career save not found", "NOT_FOUND");

  const sourceMeta = await saveService.getMeta(input.saveId);
  if (!sourceMeta?.currentDate || sourceMeta.currentDate !== startDate) {
    throw new WorldError("Career save changed; refresh and try again", "CONFLICT");
  }

  // Shared simulation must never mutate the user's original offline career.
  // The cloned save is intentionally not added to the user's personal saves list;
  // world members access it only through membership-scoped world routes.
  const worldSave = await saveService.cloneSave(input.saveId, `${name} (Shared World)`);
  if (worldSave.currentDate !== startDate) {
    await saveService.deleteSave(worldSave.id);
    throw new WorldError("Career save changed while the world was being created; retry", "CONFLICT");
  }
  if (!worldSave.clubId || !(await saveService.resolveSquadId(worldSave.id, worldSave.clubId))) {
    await saveService.deleteSave(worldSave.id);
    throw new WorldError("The selected career save has no valid managed club", "CONFLICT");
  }
  const id = randomUUID();
  const now = Date.now();
  try {
    const create = db.transaction(() => {
      db.prepare(
        `INSERT INTO worlds (world_id, name, owner_user_id, save_id, status, current_date, revision, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'lobby', ?, 0, ?, ?)`,
      ).run(id, name, input.ownerUserId, worldSave.id, startDate, now, now);
      db.prepare(
        `INSERT INTO world_members (world_id, user_id, role, club_id, joined_at)
         VALUES (?, ?, 'owner', ?, ?)`,
      ).run(id, input.ownerUserId, worldSave.clubId, now);
      db.prepare(
        `INSERT INTO world_member_training (world_id, user_id, training_json, updated_at)
         VALUES (?, ?, ?, ?)`,
      ).run(
        id,
        input.ownerUserId,
        JSON.stringify({
          intensity: worldSave.training_intensity ?? DEFAULT_TRAINING_INTENSITY,
          minEnergyToTrain: worldSave.min_energy_to_train ?? DEFAULT_MIN_ENERGY_TO_TRAIN,
        }),
        now,
      );
    });
    create();
  } catch (error) {
    await saveService.deleteSave(worldSave.id);
    throw error;
  }

  const world = getWorldForMember(id, input.ownerUserId);
  if (!world) {
    await saveService.deleteSave(worldSave.id);
    throw new Error("Created world could not be read");
  }
  return world;
}

export function listWorldsForUser(userId: string): WorldSummary[] {
  const rows = db.prepare(
    `${MEMBER_SELECT}
     WHERE m.user_id = ?
     ORDER BY w.updated_at DESC`,
  ).all(userId) as WorldRow[];
  return rows.map(mapWorld);
}

export function getWorldForMember(worldId: string, userId: string): WorldSummary | null {
  const row = db.prepare(
    `${MEMBER_SELECT}
     WHERE w.world_id = ? AND m.user_id = ?`,
  ).get(worldId, userId) as WorldRow | null;
  return row ? mapWorld(row) : null;
}

function requireOwner(worldId: string, userId: string): void {
  const row = db.prepare(
    "SELECT role FROM world_members WHERE world_id = ? AND user_id = ?",
  ).get(worldId, userId) as { role: WorldRole } | null;
  if (!row) throw new WorldError("World not found", "NOT_FOUND");
  if (row.role !== "owner") throw new WorldError("Only the world owner can do this", "FORBIDDEN");
}

export function createWorldInvite(input: {
  worldId: string;
  actorUserId: string;
  role?: "manager" | "observer";
  expiresInMs?: number;
  maxUses?: number;
}): { token: string; expiresAt: number; role: "manager" | "observer"; maxUses: number } {
  requireOwner(input.worldId, input.actorUserId);
  const role = input.role ?? "manager";
  const expiresInMs = Math.min(
    MAX_INVITE_TTL_MS,
    Math.max(60_000, input.expiresInMs ?? DEFAULT_INVITE_TTL_MS),
  );
  const maxUses = Math.max(1, Math.min(20, Math.floor(input.maxUses ?? 1)));
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = Date.now() + expiresInMs;

  db.prepare(
    `INSERT INTO world_invites
      (invite_id, world_id, token_hash, invited_by, role, expires_at, max_uses, uses, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
  ).run(randomUUID(), input.worldId, tokenHash, input.actorUserId, role, expiresAt, maxUses, Date.now());

  return { token, expiresAt, role, maxUses };
}

export function joinWorldWithInvite(token: string, userId: string): WorldSummary {
  if (!token || token.length > 256 || !userId) {
    throw new WorldError("Invalid invitation", "INVALID_INVITE");
  }
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const join = db.transaction(() => {
    const invite = db.prepare(
      `SELECT invite_id AS inviteId, world_id AS worldId, role, expires_at AS expiresAt,
              max_uses AS maxUses, uses
       FROM world_invites WHERE token_hash = ?`,
    ).get(tokenHash) as {
      inviteId: string; worldId: string; role: "manager" | "observer";
      expiresAt: number; maxUses: number; uses: number;
    } | null;

    if (!invite) throw new WorldError("Invitation not found", "INVALID_INVITE");
    if (invite.expiresAt <= Date.now()) throw new WorldError("Invitation expired", "INVITE_EXPIRED");

    const existing = db.prepare(
      "SELECT 1 AS hit FROM world_members WHERE world_id = ? AND user_id = ?",
    ).get(invite.worldId, userId);
    if (!existing) {
      const update = db.prepare(
        "UPDATE world_invites SET uses = uses + 1 WHERE invite_id = ? AND uses < max_uses AND expires_at > ?",
      ).run(invite.inviteId, Date.now());
      if (update.changes !== 1) {
        throw new WorldError("Invitation has reached its use limit", "INVITE_EXHAUSTED");
      }
      db.prepare(
        `INSERT INTO world_members (world_id, user_id, role, joined_at)
         VALUES (?, ?, ?, ?)`,
      ).run(invite.worldId, userId, invite.role, Date.now());
    }
    return invite.worldId;
  });
  const worldId = join();
  const world = getWorldForMember(worldId, userId);
  if (!world) throw new Error("Joined world could not be read");
  return world;
}

export async function assignWorldClub(input: {
  worldId: string;
  userId: string;
  clubId: string;
}): Promise<WorldSummary> {
  const clubId = input.clubId.trim();
  if (!clubId || clubId.length > 128) throw new WorldError("Invalid club", "INVALID_INPUT");
  const saveId = getWorldSaveIdForMember(input.worldId, input.userId);
  if (!saveId) throw new WorldError("World not found", "NOT_FOUND");
  const member = db.prepare(
    "SELECT role FROM world_members WHERE world_id = ? AND user_id = ?",
  ).get(input.worldId, input.userId) as { role: WorldRole } | null;
  if (!member) throw new WorldError("World not found", "NOT_FOUND");
  if (member.role === "owner") {
    const meta = await saveService.getMeta(saveId);
    if (meta?.clubId !== clubId) {
      throw new WorldError("The world owner continues with the club from the selected career save", "FORBIDDEN");
    }
  }
  const savedSquads = await saveService.getAllSquads(saveId);
  if (!savedSquads.some((squad) => String(squad.id) === clubId)) {
    throw new WorldError("Club does not exist in this world's career save", "INVALID_INPUT");
  }
  const update = db.prepare(
    `UPDATE world_members SET club_id = ?
     WHERE world_id = ? AND user_id = ? AND role IN ('owner', 'manager')`,
  ).run(clubId, input.worldId, input.userId);
  if (update.changes !== 1) {
    const member = db.prepare(
      "SELECT role FROM world_members WHERE world_id = ? AND user_id = ?",
    ).get(input.worldId, input.userId) as { role: WorldRole } | null;
    if (!member) throw new WorldError("World not found", "NOT_FOUND");
    if (member.role !== "manager" && member.role !== "owner") {
      throw new WorldError("Only club managers can select a club", "FORBIDDEN");
    }
  }
  const world = getWorldForMember(input.worldId, input.userId);
  if (!world) throw new WorldError("World not found", "NOT_FOUND");
  return world;
}

export function setWorldStatus(input: {
  worldId: string;
  actorUserId: string;
  status: "active" | "paused" | "archived";
  expectedRevision: number;
}): WorldSummary {
  requireOwner(input.worldId, input.actorUserId);
  let publishedEvent: {
    sequence: number;
    actorUserId: string;
    eventType: string;
    payload: unknown;
    idempotencyKey: string;
    createdAt: number;
  } | null = null;
  const changeStatus = db.transaction(() => {
    const current = db.prepare(
      "SELECT status, revision FROM worlds WHERE world_id = ?",
    ).get(input.worldId) as { status: WorldStatus; revision: number } | null;
    if (!current) throw new WorldError("World not found", "NOT_FOUND");
    if (current.revision !== input.expectedRevision || current.status === "archived") {
      throw new WorldError("World changed; refresh and try again", "CONFLICT");
    }
    if (input.status === "active") {
      const assigned = db.prepare(
        `SELECT COUNT(*) AS count FROM world_members
         WHERE world_id = ? AND role IN ('owner', 'manager') AND club_id IS NOT NULL`,
      ).get(input.worldId) as { count: number };
      if (assigned.count === 0) {
        throw new WorldError("At least one manager must select a club before the world starts", "CONFLICT");
      }
    }
    const now = Date.now();
    const nextRevision = current.revision + 1;
    const update = db.prepare(
      `UPDATE worlds SET status = ?, revision = ?, updated_at = ?
       WHERE world_id = ? AND revision = ? AND status != 'archived'`,
    ).run(input.status, nextRevision, now, input.worldId, input.expectedRevision);
    if (update.changes !== 1) throw new WorldError("World changed; refresh and try again", "CONFLICT");
    const event = {
      sequence: nextRevision,
      actorUserId: input.actorUserId,
      eventType: "world.status_changed",
      payload: { from: current.status, to: input.status },
      idempotencyKey: randomUUID(),
      createdAt: now,
    };
    db.prepare(
      `INSERT INTO world_events
        (world_id, sequence, actor_user_id, event_type, payload_json, idempotency_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      input.worldId,
      event.sequence,
      event.actorUserId,
      event.eventType,
      JSON.stringify(event.payload),
      event.idempotencyKey,
      event.createdAt,
    );
    publishedEvent = event;
  });
  changeStatus();
  if (publishedEvent) publishWorldEvent(input.worldId, publishedEvent);
  const world = getWorldForMember(input.worldId, input.actorUserId);
  if (!world) throw new WorldError("World not found", "NOT_FOUND");
  return world;
}

export function advanceWorldDate(input: {
  worldId: string;
  actorUserId: string;
  expectedRevision: number;
  nextDate: string;
  idempotencyKey: string;
}): WorldSummary {
  requireOwner(input.worldId, input.actorUserId);
  const nextDate = normalizeDate(input.nextDate);
  if (!input.idempotencyKey || input.idempotencyKey.length > 128) {
    throw new WorldError("A valid idempotency key is required", "INVALID_INPUT");
  }

  const advance = db.transaction(() => {
    const previous = db.prepare(
      `SELECT sequence FROM world_events WHERE world_id = ? AND idempotency_key = ?`,
    ).get(input.worldId, input.idempotencyKey) as { sequence: number } | null;
    if (previous) return;

    const current = db.prepare(
      'SELECT "current_date" AS currentDate, revision, status FROM worlds WHERE world_id = ?',
    ).get(input.worldId) as { currentDate: string; revision: number; status: WorldStatus } | null;
    if (!current) throw new WorldError("World not found", "NOT_FOUND");
    if (current.status !== "active") throw new WorldError("World is not active", "CONFLICT");
    if (current.revision !== input.expectedRevision) {
      throw new WorldError("World changed; refresh and try again", "CONFLICT");
    }
    if (nextDate <= current.currentDate) {
      throw new WorldError("World date must move forward", "INVALID_INPUT");
    }

    const now = Date.now();
    const nextRevision = current.revision + 1;
    const update = db.prepare(
      `UPDATE worlds SET current_date = ?, revision = ?, updated_at = ?
       WHERE world_id = ? AND revision = ? AND status = 'active'`,
    ).run(nextDate, nextRevision, now, input.worldId, input.expectedRevision);
    if (update.changes !== 1) throw new WorldError("World changed; refresh and try again", "CONFLICT");

    db.prepare(
      `INSERT INTO world_events
        (world_id, sequence, actor_user_id, event_type, payload_json, idempotency_key, created_at)
       VALUES (?, ?, ?, 'world.date_advanced', ?, ?, ?)`,
    ).run(
      input.worldId,
      nextRevision,
      input.actorUserId,
      JSON.stringify({ from: current.currentDate, to: nextDate }),
      input.idempotencyKey,
      now,
    );
  });
  advance();

  const world = getWorldForMember(input.worldId, input.actorUserId);
  if (!world) throw new WorldError("World not found", "NOT_FOUND");
  return world;
}

export interface WorldEvent {
  sequence: number;
  actorUserId: string | null;
  eventType: string;
  payload: unknown;
  idempotencyKey: string;
  createdAt: number;
}

/** Read an ordered event page. Membership is checked before any event data is returned. */
export function listWorldEvents(input: {
  worldId: string;
  userId: string;
  afterSequence?: number;
  limit?: number;
}): WorldEvent[] {
  const member = db.prepare(
    "SELECT 1 AS hit FROM world_members WHERE world_id = ? AND user_id = ?",
  ).get(input.worldId, input.userId);
  if (!member) throw new WorldError("World not found", "NOT_FOUND");

  const afterSequence = Math.max(0, Math.floor(input.afterSequence ?? 0));
  const limit = Math.max(1, Math.min(200, Math.floor(input.limit ?? 100)));
  const rows = db.prepare(
    `SELECT sequence, actor_user_id AS actorUserId, event_type AS eventType,
            payload_json AS payloadJson, idempotency_key AS idempotencyKey,
            created_at AS createdAt
     FROM world_events
     WHERE world_id = ? AND sequence > ?
     ORDER BY sequence ASC
     LIMIT ?`,
  ).all(input.worldId, afterSequence, limit) as Array<{
    sequence: number;
    actorUserId: string | null;
    eventType: string;
    payloadJson: string;
    idempotencyKey: string;
    createdAt: number;
  }>;

  return rows.map((row) => ({
    sequence: row.sequence,
    actorUserId: row.actorUserId,
    eventType: row.eventType,
    payload: JSON.parse(row.payloadJson),
    idempotencyKey: row.idempotencyKey,
    createdAt: row.createdAt,
  }));
}

export function createWorldSnapshot(input: {
  worldId: string;
  actorUserId: string;
  sequence: number;
  snapshot: unknown;
}): { snapshotId: string; sequence: number; createdAt: number } {
  requireOwner(input.worldId, input.actorUserId);
  if (!Number.isInteger(input.sequence) || input.sequence < 0) {
    throw new WorldError("Invalid snapshot sequence", "INVALID_INPUT");
  }
  const snapshotJson = JSON.stringify(input.snapshot);
  if (!snapshotJson || snapshotJson.length > 5_000_000) {
    throw new WorldError("Snapshot must be valid JSON under 5 MB", "INVALID_INPUT");
  }
  const world = db.prepare(
    "SELECT revision FROM worlds WHERE world_id = ?",
  ).get(input.worldId) as { revision: number } | null;
  if (!world) throw new WorldError("World not found", "NOT_FOUND");
  if (input.sequence > world.revision) {
    throw new WorldError("Snapshot cannot be ahead of the world revision", "INVALID_INPUT");
  }

  const snapshotId = randomUUID();
  const createdAt = Date.now();
  db.prepare(
    `INSERT INTO world_snapshots (snapshot_id, world_id, sequence, snapshot_json, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(snapshotId, input.worldId, input.sequence, snapshotJson, createdAt);
  return { snapshotId, sequence: input.sequence, createdAt };
}

export function getLatestWorldSnapshot(worldId: string, userId: string): {
  sequence: number;
  snapshot: unknown;
  createdAt: number;
} | null {
  const member = db.prepare(
    "SELECT 1 AS hit FROM world_members WHERE world_id = ? AND user_id = ?",
  ).get(worldId, userId);
  if (!member) throw new WorldError("World not found", "NOT_FOUND");
  const row = db.prepare(
    `SELECT sequence, snapshot_json AS snapshotJson, created_at AS createdAt
     FROM world_snapshots WHERE world_id = ?
     ORDER BY sequence DESC LIMIT 1`,
  ).get(worldId) as { sequence: number; snapshotJson: string; createdAt: number } | null;
  return row
    ? { sequence: row.sequence, snapshot: JSON.parse(row.snapshotJson), createdAt: row.createdAt }
    : null;
}

/** Internal lookup for trusted simulation workers. Never expose another member's save id to clients. */
export function getWorldSaveIdForMember(worldId: string, userId: string): string | null {
  const row = db.prepare(
    `SELECT w.save_id AS saveId
     FROM worlds w
     JOIN world_members m ON m.world_id = w.world_id
     WHERE w.world_id = ? AND m.user_id = ?`,
  ).get(worldId, userId) as { saveId: string | null } | null;
  return row?.saveId ?? null;
}

export function getWorldMemberTactics(worldId: string, userId: string): TacticsSave | null {
  const member = db.prepare(
    "SELECT role, club_id AS clubId FROM world_members WHERE world_id = ? AND user_id = ?",
  ).get(worldId, userId) as { role: WorldRole; clubId: string | null } | null;
  if (!member) throw new WorldError("World not found", "NOT_FOUND");
  if (member.role === "observer") throw new WorldError("Observers cannot edit or read club tactics", "FORBIDDEN");
  if (!member.clubId) throw new WorldError("Select a club before managing tactics", "CONFLICT");

  const row = db.prepare(
    `SELECT tactics_json AS tacticsJson FROM world_member_tactics
     WHERE world_id = ? AND user_id = ?`,
  ).get(worldId, userId) as { tacticsJson: string } | null;
  return row ? JSON.parse(row.tacticsJson) as TacticsSave : null;
}

export function saveWorldMemberTactics(input: {
  worldId: string;
  userId: string;
  tactics: TacticsSave;
}): TacticsSave {
  const member = db.prepare(
    "SELECT role, club_id AS clubId FROM world_members WHERE world_id = ? AND user_id = ?",
  ).get(input.worldId, input.userId) as { role: WorldRole; clubId: string | null } | null;
  if (!member) throw new WorldError("World not found", "NOT_FOUND");
  if (member.role === "observer") throw new WorldError("Observers cannot edit club tactics", "FORBIDDEN");
  if (!member.clubId) throw new WorldError("Select a club before managing tactics", "CONFLICT");

  const { formation, tactical_style, lineup } = input.tactics ?? ({} as TacticsSave);
  if (typeof formation !== "string" || formation.length < 1 || formation.length > 32) {
    throw new WorldError("Invalid formation", "INVALID_INPUT");
  }
  if (!TACTICAL_STYLE_OPTIONS.some((option) => option.value === tactical_style)) {
    throw new WorldError("Invalid tactical style", "INVALID_INPUT");
  }
  if (!Array.isArray(lineup) || lineup.length > 11 ||
      lineup.some((id) => typeof id !== "string" || id.length > 128) ||
      new Set(lineup).size !== lineup.length) {
    throw new WorldError("Starting XI must contain up to 11 unique player IDs", "INVALID_INPUT");
  }

  const tactics: TacticsSave = { formation, tactical_style, lineup };
  db.prepare(
    `INSERT INTO world_member_tactics (world_id, user_id, tactics_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(world_id, user_id) DO UPDATE SET
       tactics_json = excluded.tactics_json,
       updated_at = excluded.updated_at`,
  ).run(input.worldId, input.userId, JSON.stringify(tactics), Date.now());
  return tactics;
}

/** Return saved tactics keyed by club ID for all human managers in a shared world. */
export function getWorldTacticsByClub(worldId: string): Record<string, TacticsSave> {
  const rows = db.prepare(
    `SELECT m.club_id AS clubId, t.tactics_json AS tacticsJson
     FROM world_members m
     JOIN world_member_tactics t
       ON t.world_id = m.world_id AND t.user_id = m.user_id
     WHERE m.world_id = ? AND m.role IN ('owner', 'manager')
       AND m.club_id IS NOT NULL`,
  ).all(worldId) as Array<{ clubId: string; tacticsJson: string }>;
  return Object.fromEntries(
    rows.map((row) => [row.clubId, JSON.parse(row.tacticsJson) as TacticsSave]),
  );
}

/** Return all clubs controlled by human managers in this world. */
export function getWorldManagedClubIds(worldId: string): string[] {
  const rows = db.prepare(
    `SELECT club_id AS clubId FROM world_members
     WHERE world_id = ? AND role IN ('owner', 'manager') AND club_id IS NOT NULL`,
  ).all(worldId) as Array<{ clubId: string }>;
  return rows.map((row) => row.clubId);
}

/** Member-scoped club assignment and save reference for world dashboard reads. */
export function getWorldMemberClub(worldId: string, userId: string): {
  saveId: string;
  clubId: string | null;
  role: WorldRole;
} | null {
  const row = db.prepare(
    `SELECT w.save_id AS saveId, m.club_id AS clubId, m.role AS role
     FROM worlds w
     JOIN world_members m ON m.world_id = w.world_id
     WHERE w.world_id = ? AND m.user_id = ?`,
  ).get(worldId, userId) as { saveId: string | null; clubId: string | null; role: WorldRole } | null;
  if (!row?.saveId) return null;
  return { saveId: row.saveId, clubId: row.clubId, role: row.role };
}

export interface WorldTrainingSettings {
  intensity: TrainingIntensity;
  minEnergyToTrain: number;
}

const DEFAULT_WORLD_TRAINING: WorldTrainingSettings = {
  intensity: DEFAULT_TRAINING_INTENSITY,
  minEnergyToTrain: DEFAULT_MIN_ENERGY_TO_TRAIN,
};

export function getWorldMemberTraining(worldId: string, userId: string): WorldTrainingSettings {
  const member = db.prepare(
    "SELECT role FROM world_members WHERE world_id = ? AND user_id = ?",
  ).get(worldId, userId) as { role: WorldRole } | null;
  if (!member) throw new WorldError("World not found", "NOT_FOUND");
  if (member.role === "observer") throw new WorldError("Observers cannot manage training", "FORBIDDEN");
  const row = db.prepare(
    `SELECT training_json AS trainingJson
     FROM world_member_training WHERE world_id = ? AND user_id = ?`,
  ).get(worldId, userId) as { trainingJson: string } | null;
  if (!row) return { ...DEFAULT_WORLD_TRAINING };
  try {
    const parsed = JSON.parse(row.trainingJson) as Partial<WorldTrainingSettings>;
    return {
      intensity: parsed.intensity === "light" || parsed.intensity === "normal" || parsed.intensity === "heavy"
        ? parsed.intensity
        : DEFAULT_WORLD_TRAINING.intensity,
      minEnergyToTrain: Number.isInteger(parsed.minEnergyToTrain)
        ? Math.max(0, Math.min(100, parsed.minEnergyToTrain!))
        : DEFAULT_WORLD_TRAINING.minEnergyToTrain,
    };
  } catch {
    return { ...DEFAULT_WORLD_TRAINING };
  }
}

export function saveWorldMemberTraining(input: {
  worldId: string;
  userId: string;
  settings: WorldTrainingSettings;
}): WorldTrainingSettings {
  if (!["light", "normal", "heavy"].includes(input.settings.intensity)) {
    throw new WorldError("Invalid training intensity", "INVALID_INPUT");
  }
  if (!Number.isInteger(input.settings.minEnergyToTrain) ||
      input.settings.minEnergyToTrain < 0 || input.settings.minEnergyToTrain > 100) {
    throw new WorldError("Minimum training energy must be between 0 and 100", "INVALID_INPUT");
  }
  const member = db.prepare(
    "SELECT role, club_id AS clubId FROM world_members WHERE world_id = ? AND user_id = ?",
  ).get(input.worldId, input.userId) as { role: WorldRole; clubId: string | null } | null;
  if (!member) throw new WorldError("World not found", "NOT_FOUND");
  if (member.role === "observer") throw new WorldError("Observers cannot manage training", "FORBIDDEN");
  if (!member.clubId) throw new WorldError("Select a club before setting training", "CONFLICT");

  db.prepare(
    `INSERT INTO world_member_training (world_id, user_id, training_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(world_id, user_id) DO UPDATE SET
       training_json = excluded.training_json,
       updated_at = excluded.updated_at`,
  ).run(input.worldId, input.userId, JSON.stringify(input.settings), Date.now());
  return { ...input.settings };
}

/** Return custom training policies keyed by the manager's currently assigned club. */
export function getWorldTrainingByClub(worldId: string): Record<string, WorldTrainingSettings> {
  const rows = db.prepare(
    `SELECT m.club_id AS clubId, t.training_json AS trainingJson
     FROM world_members m
     JOIN world_member_training t
       ON t.world_id = m.world_id AND t.user_id = m.user_id
     WHERE m.world_id = ? AND m.role IN ('owner', 'manager')
       AND m.club_id IS NOT NULL`,
  ).all(worldId) as Array<{ clubId: string; trainingJson: string }>;
  const result: Record<string, WorldTrainingSettings> = {};
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.trainingJson) as WorldTrainingSettings;
      if ((parsed.intensity === "light" || parsed.intensity === "normal" || parsed.intensity === "heavy") &&
          Number.isInteger(parsed.minEnergyToTrain) &&
          parsed.minEnergyToTrain >= 0 && parsed.minEnergyToTrain <= 100) {
        result[row.clubId] = parsed;
      }
    } catch {
      // Ignore malformed per-member preferences and let the daily engine use defaults.
    }
  }
  return result;
}


export interface WorldInboxMessage {
  id: string;
  date: string;
  category: string;
  subject: string;
  preview: string;
  payload: unknown;
  read: boolean;
  createdAt: number;
}

/** Read only the signed-in member's private world inbox. */
export function listWorldInbox(input: {
  worldId: string;
  userId: string;
  unreadOnly?: boolean;
  limit?: number;
}): WorldInboxMessage[] {
  const member = db.prepare(
    "SELECT 1 AS hit FROM world_members WHERE world_id = ? AND user_id = ?",
  ).get(input.worldId, input.userId);
  if (!member) throw new WorldError("World not found", "NOT_FOUND");

  const limit = Math.max(1, Math.min(100, Math.floor(input.limit ?? 50)));
  const rows = db.prepare(
    `SELECT message_id AS id, date, category, subject, preview,
            payload_json AS payloadJson, read_at AS readAt, created_at AS createdAt
     FROM world_member_inbox
     WHERE world_id = ? AND user_id = ? ${input.unreadOnly ? "AND read_at IS NULL" : ""}
     ORDER BY created_at DESC, message_id DESC
     LIMIT ?`,
  ).all(input.worldId, input.userId, limit) as Array<{
    id: string; date: string; category: string; subject: string; preview: string;
    payloadJson: string; readAt: number | null; createdAt: number;
  }>;

  return rows.map((row) => ({
    id: row.id,
    date: row.date,
    category: row.category,
    subject: row.subject,
    preview: row.preview,
    payload: JSON.parse(row.payloadJson),
    read: row.readAt !== null,
    createdAt: row.createdAt,
  }));
}

/** Mark one member-owned inbox entry as read; other members cannot address it. */
export function markWorldInboxMessageRead(input: {
  worldId: string;
  userId: string;
  messageId: string;
}): boolean {
  const member = db.prepare(
    "SELECT 1 AS hit FROM world_members WHERE world_id = ? AND user_id = ?",
  ).get(input.worldId, input.userId);
  if (!member) throw new WorldError("World not found", "NOT_FOUND");
  const result = db.prepare(
    `UPDATE world_member_inbox SET read_at = ?
     WHERE world_id = ? AND user_id = ? AND message_id = ? AND read_at IS NULL`,
  ).run(Date.now(), input.worldId, input.userId, input.messageId);
  return result.changes === 1;
}


export function countUnreadWorldInbox(worldId: string, userId: string): number {
  const member = db.prepare(
    "SELECT 1 AS hit FROM world_members WHERE world_id = ? AND user_id = ?",
  ).get(worldId, userId);
  if (!member) throw new WorldError("World not found", "NOT_FOUND");
  const row = db.prepare(
    "SELECT COUNT(*) AS count FROM world_member_inbox WHERE world_id = ? AND user_id = ? AND read_at IS NULL",
  ).get(worldId, userId) as { count: number };
  return row.count;
}
