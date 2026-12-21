import { Database } from "bun:sqlite";
import { mkdirSync } from "fs";
import { RUNTIME_DATA_DIR } from "@/backend/runtimeDir";

mkdirSync(RUNTIME_DATA_DIR, { recursive: true });

export const db = new Database(`${RUNTIME_DATA_DIR}/touchlines.db`);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id         TEXT PRIMARY KEY,
    email      TEXT UNIQUE NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS magic_codes (
    email      TEXT NOT NULL,
    code       TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    used       INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_magic_codes_email_code ON magic_codes(email, code);

  CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id),
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

  CREATE TABLE IF NOT EXISTS saves (
    save_id    TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id),
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_saves_user ON saves(user_id);
  -- Stable local identity used by offline-first single-player careers.
  -- Satisfies the saves.user_id foreign key without email login.
  INSERT OR IGNORE INTO users (id, email, created_at)
  VALUES ('touchlines-local-player', 'offline@local.touchlines', strftime('%s','now') * 1000);

  -- Shared online worlds are separate from local single-player saves.
  CREATE TABLE IF NOT EXISTS worlds (
    world_id       TEXT PRIMARY KEY,
    name           TEXT NOT NULL,
    owner_user_id  TEXT NOT NULL REFERENCES users(id),
    save_id        TEXT REFERENCES saves(save_id),
    status         TEXT NOT NULL DEFAULT 'lobby'
                   CHECK (status IN ('lobby', 'active', 'paused', 'archived')),
    current_date   TEXT NOT NULL,
    revision       INTEGER NOT NULL DEFAULT 0,
    created_at     INTEGER NOT NULL,
    updated_at     INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_worlds_owner ON worlds(owner_user_id);

  CREATE TABLE IF NOT EXISTS world_members (
    world_id   TEXT NOT NULL REFERENCES worlds(world_id) ON DELETE CASCADE,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role       TEXT NOT NULL CHECK (role IN ('owner', 'manager', 'observer')),
    club_id    TEXT,
    joined_at  INTEGER NOT NULL,
    PRIMARY KEY (world_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_world_members_user ON world_members(user_id);

  CREATE TABLE IF NOT EXISTS world_member_tactics (
    world_id     TEXT NOT NULL,
    user_id      TEXT NOT NULL,
    tactics_json TEXT NOT NULL,
    updated_at   INTEGER NOT NULL,
    PRIMARY KEY (world_id, user_id),
    FOREIGN KEY (world_id, user_id)
      REFERENCES world_members(world_id, user_id) ON DELETE CASCADE
  );
  DROP INDEX IF EXISTS idx_world_unique_manager_club;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_world_unique_manager_club
    ON world_members(world_id, club_id)
    WHERE club_id IS NOT NULL AND role IN ('owner', 'manager');

  CREATE TABLE IF NOT EXISTS world_member_training (
    world_id      TEXT NOT NULL REFERENCES worlds(world_id) ON DELETE CASCADE,
    user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    training_json TEXT NOT NULL,
    updated_at    INTEGER NOT NULL,
    PRIMARY KEY (world_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS world_invites (
    invite_id     TEXT PRIMARY KEY,
    world_id      TEXT NOT NULL REFERENCES worlds(world_id) ON DELETE CASCADE,
    token_hash    TEXT NOT NULL UNIQUE,
    invited_by    TEXT NOT NULL REFERENCES users(id),
    role          TEXT NOT NULL DEFAULT 'manager'
                  CHECK (role IN ('manager', 'observer')),
    expires_at    INTEGER NOT NULL,
    max_uses      INTEGER NOT NULL DEFAULT 1 CHECK (max_uses > 0),
    uses          INTEGER NOT NULL DEFAULT 0 CHECK (uses >= 0),
    created_at    INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_world_invites_world ON world_invites(world_id);

  CREATE TABLE IF NOT EXISTS world_advance_locks (
    world_id   TEXT PRIMARY KEY REFERENCES worlds(world_id) ON DELETE CASCADE,
    token      TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS world_events (
    world_id       TEXT NOT NULL REFERENCES worlds(world_id) ON DELETE CASCADE,
    sequence       INTEGER NOT NULL,
    actor_user_id  TEXT REFERENCES users(id),
    event_type     TEXT NOT NULL,
    payload_json   TEXT NOT NULL DEFAULT '{}',
    idempotency_key TEXT NOT NULL,
    created_at     INTEGER NOT NULL,
    PRIMARY KEY (world_id, sequence),
    UNIQUE (world_id, idempotency_key)
  );

  CREATE TABLE IF NOT EXISTS world_snapshots (
    snapshot_id    TEXT PRIMARY KEY,
    world_id       TEXT NOT NULL REFERENCES worlds(world_id) ON DELETE CASCADE,
    sequence       INTEGER NOT NULL,
    snapshot_json  TEXT NOT NULL,
    created_at     INTEGER NOT NULL,
    UNIQUE (world_id, sequence)
  );
  CREATE INDEX IF NOT EXISTS idx_world_snapshots_world ON world_snapshots(world_id, sequence DESC);

  -- Private inbox entries are scoped to an individual world member.
  CREATE TABLE IF NOT EXISTS world_member_inbox (
    message_id  TEXT NOT NULL,
    world_id    TEXT NOT NULL,
    user_id     TEXT NOT NULL,
    date        TEXT NOT NULL,
    category    TEXT NOT NULL,
    subject     TEXT NOT NULL,
    preview     TEXT NOT NULL,
    payload_json TEXT NOT NULL DEFAULT '{}',
    read_at     INTEGER,
    created_at  INTEGER NOT NULL,
    PRIMARY KEY (world_id, user_id, message_id),
    FOREIGN KEY (world_id, user_id)
      REFERENCES world_members(world_id, user_id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_world_member_inbox_unread
    ON world_member_inbox(world_id, user_id, read_at, created_at DESC);
`);


// Forward-compatible migration for databases created before world/save linking.
const worldColumns = db.prepare("PRAGMA table_info(worlds)").all() as Array<{ name: string }>;
if (!worldColumns.some((column) => column.name === "save_id")) {
  db.exec("ALTER TABLE worlds ADD COLUMN save_id TEXT REFERENCES saves(save_id)");
}
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_worlds_save ON worlds(save_id) WHERE save_id IS NOT NULL");
