# Shared Online World — Technical Design

## Purpose

The online world is a shared server-owned simulation. A player's browser is a client, not the authority for world date, fixtures, results, transfers, or club ownership. Local offline careers remain separate and continue to work without an account.

## Current foundation

The first backend foundation now includes:
- Persistent world records linked to exactly one career save owned by the world creator, with status, date, and revision.
- World membership with owner, manager, and observer roles.
- Single-use or limited-use invitation tokens. Only token hashes are stored.
- One managed club per manager slot in a world.
- Separate validated tactical settings for each owner/manager, stored independently inside the same world.
- An append-only event sequence with idempotency keys.
- Snapshot storage for future world-state checkpoints.
- Authenticated API endpoints for world creation, listing, joining, inviting, club selection, status, date advancement, event catch-up, and snapshot reads.
- A responsive lobby screen supports creating worlds, joining by invitation token, selecting a club, and issuing manager invitations.
- Offline anonymous identity is explicitly rejected by shared-world endpoints.

The first shared daily simulation path is now connected to the existing career engine. It advances one calendar day for the leagues included in the linked career save, simulates that day's fixtures, updates match results and standings, runs the existing training/rest and transfer-market pipeline, records day events, and handles the existing season rollover logic. Each human manager's saved formation and lineup are supplied to their club's headless match simulation.

This is an initial playable simulation slice, not the finished global multiplayer game. It does not yet provide live push updates, a full world-wide database, independent world-save cloning, per-manager transfer/finance permissions, or the complete management UI. The existing headless engine currently consumes formations and lineups; tactical-style effects still need to be wired into the headless match configuration. Finance processing is limited to what the existing single-career daily pipeline already supports.

## Data model

### worlds
One row per shared career:
- world_id, name, owner_user_id
- status: lobby, active, paused, archived
- current_date
- revision
- created_at, updated_at

Every state-changing command carries the revision the client last observed. The server performs compare-and-swap updates and returns a conflict when another command has already advanced the world.

### world_members
One row per user and world:
- role: owner, manager, observer
- optional club_id
- joined_at

A partial unique index prevents two managers from controlling the same club. The owner may also select a club.

### world_invites
- Random high-entropy invite token is shown only at creation.
- Only SHA-256 token hash is persisted.
- Invite role is manager or observer.
- Expiration and maximum-use count are checked inside a transaction.
- A repeated join by an existing member is idempotent and does not consume another use.

### world_events
Append-only ordered events:
- world_id + sequence is the primary key.
- actor, event type, JSON payload, idempotency key, timestamp.
- Unique idempotency key per world prevents a retried request from applying twice.

### world_snapshots
Stores a serialized checkpoint at a specific event sequence. A future event replay service can load the latest snapshot and replay only later events rather than reconstructing a career from its beginning.

## API contract

All endpoints require a signed-in online account. The local anonymous offline identity receives HTTP 403.

- GET /api/worlds — list worlds the current user belongs to.
- POST /api/worlds — create a lobby from one of the current user's existing career saves. The world date is taken from that save. A save cannot be linked to more than one world.
- GET /api/worlds/:worldId — read membership-scoped world summary.
- POST /api/worlds/:worldId/invites — owner creates a manager/observer invite.
- POST /api/worlds/join — join using an invite token.
- PATCH /api/worlds/:worldId/club — assign a club to the current owner/manager.
- POST /api/worlds/:worldId/status — owner activates, pauses, or archives with expected revision.
- POST /api/worlds/:worldId/advance — an owner or manager requests one simulated day with expected revision and idempotency key. The server runs the existing daily career pipeline against a buffered save, then commits the new shared date and a `world.day_simulated` event. A per-world leased lock prevents two managers from simulating the same day concurrently.
- GET /api/worlds/:worldId/tactics — read the current manager's own club tactics.
- PUT /api/worlds/:worldId/tactics — save the current manager's own club tactics.
- GET /api/worlds/:worldId/events?after=0&limit=100 — membership-scoped ordered event catch-up.
- GET /api/worlds/:worldId/snapshot — members read the latest server-managed checkpoint.

Snapshot creation is internal to trusted server jobs; clients cannot submit arbitrary snapshots. A route returning a world summary never exposes invitation hashes or other members' private account details.

## World clock rules

1. A newly created world starts in lobby state.
2. Only the owner can activate, pause, or archive the world. An owner or manager can request the next simulated day.
3. Date advancement must be strictly forward.
4. Revision must match the latest world revision.
5. Status and date changes are written to the event log in the same database transaction as the world update. The daily career save is buffered and flushed before the world date is committed; if the process stops after the save checkpoint but before the event commit, the next request reconciles that completed day rather than simulating it twice.
6. Repeated idempotency keys do not apply the same advance twice.
7. A user's personal pause is a client display preference, not a shared world pause.
8. The daily simulation currently reuses the existing single-career engine for the active leagues present in the linked save. It is not yet a complete world-wide simulation, and it does not yet process every proposed injury, media, governance, or global-economy system.

## Next engineering steps

1. Connect a world to a complete save/world-state snapshot and support multiple human-controlled clubs in that same save.
2. Extend the shared daily simulation from the leagues in one career save to a validated world database with background simulation levels of detail.
3. Move long-running world advances into durable background jobs and add worker leases/heartbeats.
4. Wire tactical styles into the headless match engine, not only formations and lineups.
5. Add independent world-save cloning so a shared career cannot mutate the user's original single-player save.
6. Add per-world club read/write APIs for squad, fixtures, standings, finances, and inbox, enforcing each manager's club permissions.
7. Store inbox messages, transfer requests, and other manager decisions per world member and club.
8. Add WebSocket notifications for new event sequences; reconnect uses the event cursor.
9. Add transfer, contract, and player-registration transaction permissions for multiple managers.
10. Add world owner removal, invite revocation, moderation, and audit tools.
11. Load-test concurrent managers, reconnects, event replay, and large worlds.

## Security and abuse prevention

- Never trust a client-supplied match result, transfer completion, club balance, or player attributes.
- Validate every world membership and role server-side.
- Hash invite tokens at rest and expire them.
- Rate-limit invite creation and world mutations.
- Use idempotency keys for every mutation that may be retried after a network timeout.
- Log administrative changes and preserve an audit trail.
- A world member must not read another user's email or private account metadata.
- Add moderation/reporting and world-owner removal tools before public open worlds launch.

## Acceptance tests

- A local offline career can still be created and saved without an account.
- Offline identity cannot create or join shared worlds.
- An authenticated user can create a lobby from their own career save and is recorded as owner.
- A user cannot create a shared world from another user's save.
- A single career save cannot be attached to multiple shared worlds.
- An invite can add a manager or observer with the correct role.
- Expired and exhausted invites are rejected.
- A repeated join by the same member is safe.
- Two managers cannot claim the same club.
- Managers can save different tactics without overwriting one another.
- Observers cannot read or change manager tactics.
- Observers cannot select clubs or advance the world.
- Stale revision updates are rejected.
- Retried idempotent advances do not increment the world date twice.
- One shared day advance runs the daily career pipeline and writes exactly one day-simulated event.
- Two managers cannot concurrently claim the same world-day simulation lock.
- Each managed club's own formation and lineup are selected for its fixtures.
- Status and date changes appear in the event log in revision order.
