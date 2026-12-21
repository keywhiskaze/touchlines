# Shared Online World — Technical Design

## Purpose

The online world is a shared server-owned simulation. A player's browser is a client, not the authority for world date, fixtures, results, transfers, or club ownership. Local offline careers remain separate and continue to work without an account.

## Current foundation

The first backend foundation now includes:
- Persistent world records linked to an independent clone of the creator's career save. The original single-player save remains untouched; the cloned world save is not exposed through the personal saves list.
- World membership with owner, manager, and observer roles.
- Single-use or limited-use invitation tokens. Only token hashes are stored.
- One managed club per manager slot in a world.
- Separate validated tactical settings for each owner/manager, stored independently inside the same world.
- An append-only event sequence with idempotency keys.
- Snapshot storage for future world-state checkpoints.
- Authenticated API endpoints for world creation, listing, joining, inviting, club selection, status, simulated day advancement, event catch-up, and snapshot reads.
- Server-Sent Events stream world events to connected managers. A small in-process event hub fans out committed events; SQLite remains the durable source for reconnect catch-up using Last-Event-ID.
- The current event hub is single-process. Multi-instance hosting will need a shared pub/sub service (for example Redis) before horizontal scaling.
- A responsive lobby screen supports creating worlds, joining by invitation token, selecting a club, and issuing manager invitations.
- Offline anonymous identity is explicitly rejected by shared-world endpoints.
- Each owner/manager has a private inbox stored separately from the shared event stream. The inbox API supports member-scoped reads, unread filtering, and marking an entry as read. Daily digest entries are written in the same SQLite transaction as the world revision and use deterministic IDs, so retries and save-checkpoint recovery do not duplicate them. This is the first inbox milestone; player-specific development and transfer notifications, offers, and club-decision workflows remain future work.

The first shared daily simulation path is now connected to the existing career engine. It advances one calendar day for the leagues included in the linked career save, simulates that day's fixtures, updates match results and standings, runs the existing training/rest and transfer-market pipeline, records day events, and handles the existing season rollover logic. Each human manager's saved formation, lineup, tactical style, training intensity, and minimum fitness threshold are supplied to their club's headless match simulation. Both teams' engine tactic configurations are reset explicitly before each headless fixture so a match cannot inherit the previous fixture's settings.

This is an initial playable simulation slice, not the finished global multiplayer game. The bundled sample currently covers only six countries and eight leagues; a world simulates the active leagues included in the selected career save, not every league on Earth. Live updates use single-process SSE fan-out and need shared pub/sub before horizontal scaling. Human clubs are protected from autonomous AI transfers, but direct manager-to-manager transfer negotiation, club-specific finance permissions, and full management screens are still incomplete. Finance processing is limited to what the existing single-career daily pipeline already supports.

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
- POST /api/worlds — create a lobby by cloning one of the current user's existing career saves. The source save's current date is copied; the original save remains separate and unchanged.
- GET /api/worlds/:worldId — read membership-scoped world summary.
- POST /api/worlds/:worldId/invites — owner creates a manager/observer invite.
- POST /api/worlds/join — join using an invite token.
- PATCH /api/worlds/:worldId/club — assign a club to the current owner/manager.
- POST /api/worlds/:worldId/status — owner activates or archives with expected revision. The current lobby UI does not expose a global pause control.
- POST /api/worlds/:worldId/advance — an owner or manager requests one simulated day with expected revision and idempotency key. The server runs the existing daily career pipeline against a buffered save, then commits the new shared date and a `world.day_simulated` event. A per-world leased lock prevents two managers from simulating the same day concurrently.
- GET /api/worlds/:worldId/tactics — read the current manager's own club tactics.
- PUT /api/worlds/:worldId/tactics — save the current manager's own club tactics.
- GET /api/worlds/:worldId/events?after=0&limit=100 — membership-scoped ordered event catch-up.
- GET /api/worlds/:worldId/events/stream?after=0 — membership-scoped Server-Sent Events stream. Reconnects resume from Last-Event-ID.
- GET /api/worlds/:worldId/snapshot — members read the latest server-managed checkpoint.

Snapshot creation is internal to trusted server jobs; clients cannot submit arbitrary snapshots. A route returning a world summary never exposes invitation hashes or other members' private account details.

## World clock rules

1. A newly created world starts in lobby state.
2. Only the owner can activate or archive the world. Any owner or manager can request the next simulated day.
3. Date advancement must be strictly forward.
4. Revision must match the latest world revision.
5. Status and date changes are written to the event log in the same database transaction as the world update. The daily career save is buffered and flushed before the world date is committed; if the process stops after the save checkpoint but before the event commit, the next request reconciles that completed day rather than simulating it twice.
6. Repeated idempotency keys do not apply the same advance twice.
7. Shared worlds are asynchronous: the server advances only when an owner or manager requests the next simulated day. Closing the app or leaving the session does not stop another manager from advancing the world. There is no player-facing global pause button.
8. The daily simulation currently reuses the existing single-career engine for the active leagues present in the linked save. It is not yet a complete world-wide simulation, and it does not yet process every proposed injury, media, governance, or global-economy system.

## Next engineering steps

1. Expand simulation beyond the leagues in one career save to a validated world database with background simulation levels of detail.
2. Move long-running world advances into durable background jobs and add worker leases/heartbeats.
3. Add per-world club read/write APIs for finances, contracts, inbox, and training, enforcing each manager's club permissions.
4. Store inbox messages, transfer requests, and other manager decisions per world member and club.
5. Replace in-process event fan-out with shared pub/sub when deploying multiple simulation/API instances; load-test SSE fan-out and reconnect behavior. Add bidirectional WebSockets only if future live interactions require them.
6. Add transfer, contract, and player-registration transaction permissions for multiple managers.
7. Add world owner removal, invite revocation, moderation, and audit tools.
8. Load-test concurrent managers, reconnects, event replay, and large worlds.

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
- Creating a shared world clones the career data and does not mutate the original offline save.
- The owner automatically retains the club from the source career; invited managers select a different unassigned club.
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
- Each managed club's own formation, lineup, and tactical style are selected for its fixtures.
- Each manager's own training intensity and minimum-fitness threshold are applied to their club's training.
- Status and date changes appear in the event log in revision order.
