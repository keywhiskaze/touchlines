import { requireAuth, requireSaveOwner } from "@/backend/auth/middleware";
import { saveService } from "@/backend/SaveService";
import { advanceSharedWorldDay } from "@/backend/WorldSimulationService";
import { subscribeWorldEvents } from "@/backend/WorldEventHub";
import {
  WorldError,
  createWorld,
  listWorldsForUser,
  getWorldForMember,
  createWorldInvite,
  joinWorldWithInvite,
  assignWorldClub,
  setWorldStatus,
  listWorldEvents,
  getLatestWorldSnapshot,
  getWorldMemberTactics,
  saveWorldMemberTactics,
  getWorldMemberClub,
  getWorldSaveIdForMember,
  getWorldMemberTraining,
  saveWorldMemberTraining,
  listWorldInbox,
  countUnreadWorldInbox,
  markWorldInboxMessageRead,
} from "@/backend/WorldService";
import type { TacticsSave } from "@/types/tacticsTypes";
import type { PlayedMatchRecording } from "@/Domain/advanceDay/matches";
import { formationForSimId } from "@/Domain/matchFormations";
import { autoFillLineup } from "@/Domain/lineupHelpers";
import { getFormationSlots } from "@/types/formationSlots";
import type { FormationShape } from "@/types/formationSlots";
import { getWorldTacticsByClub } from "@/backend/WorldService";

type ParamsRequest = Request & { params: Record<string, string> };

function parseBody<T>(req: Request): Promise<T | null> {
  return req.json().catch(() => null) as Promise<T | null>;
}

function worldError(error: unknown): Response {
  if (error instanceof WorldError) {
    const status =
      error.code === "NOT_FOUND" ? 404 :
      error.code === "FORBIDDEN" ? 403 :
      error.code === "CONFLICT" || error.code === "INVITE_EXHAUSTED" ? 409 :
      error.code === "INVITE_EXPIRED" || error.code === "INVALID_INVITE" ? 400 : 400;
    return Response.json({ error: error.message, code: error.code }, { status });
  }
  if (error instanceof Error && /UNIQUE constraint failed/.test(error.message)) {
    return Response.json({ error: "That club is already managed in this world", code: "CLUB_TAKEN" }, { status: 409 });
  }
  console.error("[worlds] request failed", error);
  return Response.json({ error: "World request failed" }, { status: 500 });
}

function isPlayedMatchRecording(value: unknown): value is PlayedMatchRecording {
  if (!value || typeof value !== "object") return false;
  const match = value as Partial<PlayedMatchRecording>;
  const energy = match.playerEnergy;
  const stats = match.playerStats;
  const ratings = match.playerRatings;
  const score = match.score;
  return Boolean(
    typeof match.fixtureId === "string" && match.fixtureId.length > 0 &&
    score && Number.isInteger(score.home) && score.home >= 0 &&
    Number.isInteger(score.away) && score.away >= 0 &&
    match.teamStats?.home && match.teamStats?.away &&
    stats && typeof stats === "object" &&
    ratings && typeof ratings === "object" &&
    energy && typeof energy === "object" &&
    Object.keys(stats).every((id) => typeof energy[id] === "number" && Number.isFinite(energy[id])) &&
    Object.values(ratings).every((rating) => typeof rating === "number" && Number.isFinite(rating)) &&
    Array.isArray(match.substitutions) &&
    typeof match.durationMs === "number" && Number.isFinite(match.durationMs) && match.durationMs >= 0
  );
}

function onlineAuth(req: Request) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  if (auth.offline) {
    return Response.json(
      { error: "Shared worlds require an authenticated online account", code: "ONLINE_ACCOUNT_REQUIRED" },
      { status: 403 },
    );
  }
  return auth;
}

export const worldRoutes = {
  "/api/worlds": async (req: Request) => {
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;

    if (req.method === "GET") {
      return Response.json(listWorldsForUser(auth.userId));
    }
    if (req.method === "POST") {
      const body = await parseBody<{ name?: unknown; saveId?: unknown }>(req);
      if (!body || typeof body.name !== "string" || typeof body.saveId !== "string") {
        return Response.json({ error: "name and saveId are required" }, { status: 400 });
      }
      const saveAuth = requireSaveOwner(req, body.saveId);
      if (saveAuth instanceof Response) return saveAuth;
      const save = await saveService.getMeta(body.saveId);
      if (!save?.currentDate) {
        return Response.json({ error: "career save not found or has no current date" }, { status: 404 });
      }
      try {
        const world = await createWorld({
          name: body.name,
          startDate: save.currentDate,
          saveId: body.saveId,
          ownerUserId: auth.userId,
        });
        return Response.json(world, { status: 201 });
      } catch (error) {
        return worldError(error);
      }
    }
    return Response.json({ error: "method not allowed" }, { status: 405 });
  },

  "/api/worlds/join": async (req: Request) => {
    if (req.method !== "POST") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    const body = await parseBody<{ token?: unknown }>(req);
    if (!body || typeof body.token !== "string") {
      return Response.json({ error: "invitation token is required" }, { status: 400 });
    }
    try {
      return Response.json(joinWorldWithInvite(body.token, auth.userId), { status: 200 });
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId": async (req: ParamsRequest) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    const world = getWorldForMember(req.params.worldId!, auth.userId);
    return world
      ? Response.json(world)
      : Response.json({ error: "world not found" }, { status: 404 });
  },

  "/api/worlds/:worldId/match-setup": async (req: ParamsRequest) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;

    try {
      const world = getWorldForMember(req.params.worldId!, auth.userId);
      if (!world) throw new WorldError("World not found", "NOT_FOUND");
      if (world.status !== "active") throw new WorldError("World must be active before playing a match", "CONFLICT");
      const member = getWorldMemberClub(req.params.worldId!, auth.userId);
      if (!member?.clubId) throw new WorldError("Select a club before playing a match", "CONFLICT");

      const saveMeta = await saveService.getMeta(member.saveId);
      if (!saveMeta?.currentDate || saveMeta.currentDate !== world.currentDate) {
        throw new WorldError("The shared world and career calendar are out of sync", "CONFLICT");
      }
      const resolvedClub = await saveService.resolveSquadId(member.saveId, member.clubId);
      if (!resolvedClub) throw new WorldError("Your club is missing from this world", "NOT_FOUND");
      const mySquad = await saveService.getSquad(member.saveId, resolvedClub.leagueSlug, resolvedClub.clubSlug);
      if (!mySquad) throw new WorldError("Your club squad could not be loaded", "NOT_FOUND");

      const todayFixtures = await saveService.getFixturesForDate(member.saveId, world.currentDate);
      const fixture = todayFixtures.find(
        (item) =>
          item.competition === resolvedClub.leagueSlug &&
          !item.played &&
          (item.home === mySquad.id || item.away === mySquad.id),
      );
      if (!fixture) throw new WorldError("Your club has no unplayed fixture today", "CONFLICT");

      const opponentId = fixture.home === mySquad.id ? fixture.away : fixture.home;
      const resolvedOpponent = await saveService.resolveSquadId(member.saveId, opponentId);
      if (!resolvedOpponent) throw new WorldError("Opponent club could not be resolved", "NOT_FOUND");
      const opponentSquad = await saveService.getSquad(
        member.saveId,
        resolvedOpponent.leagueSlug,
        resolvedOpponent.clubSlug,
      );
      if (!opponentSquad) throw new WorldError("Opponent squad could not be loaded", "NOT_FOUND");

      const storedTactics = getWorldMemberTactics(req.params.worldId!, auth.userId);
      const myFormation = formationForSimId(storedTactics.formation);
      const slots = getFormationSlots(myFormation as unknown as FormationShape, "attacking");
      const validPlayerIds = new Set(mySquad.players.map((player) => player.id));
      const selectedIds = [...new Set(storedTactics.lineup.filter((id) => validPlayerIds.has(id)))];
      const autoIds = autoFillLineup(slots, mySquad.players);
      const selectedSet = new Set(selectedIds);
      const myLineup = [...selectedIds, ...autoIds.filter((id) => !selectedSet.has(id))].slice(0, 11);
      if (myLineup.length !== 11) {
        throw new WorldError("Your club does not have 11 available players for this match", "CONFLICT");
      }
      const myTactics: TacticsSave = { ...storedTactics, lineup: myLineup };
      const opponentTactics = getWorldTacticsByClub(req.params.worldId!)[opponentId] ?? null;
      const oppFormation = formationForSimId(opponentTactics?.formation ?? "4-3-3");

      return Response.json({
        save: {
          ...saveMeta,
          leagueSlug: resolvedClub.leagueSlug,
          clubId: member.clubId,
          clubName: mySquad.name,
          clubColors: mySquad.colors,
          currentDate: world.currentDate,
        },
        mySquad,
        mySquadId: mySquad.id,
        fixture,
        opponentSquad,
        myFormation,
        oppFormation,
        myLineup,
        myTactics,
        opponentTactics,
        world: { id: world.id, revision: world.revision },
      });
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId/tactics": async (req: ParamsRequest) => {
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    if (req.method === "GET") {
      try {
        return Response.json(getWorldMemberTactics(req.params.worldId!, auth.userId) ?? {
          formation: "4-3-3",
          tactical_style: "balanced",
          lineup: [],
        });
      } catch (error) {
        return worldError(error);
      }
    }
    if (req.method === "PUT") {
      const body = await parseBody<Partial<TacticsSave>>(req);
      if (!body || typeof body.formation !== "string" ||
          typeof body.tactical_style !== "string" || !Array.isArray(body.lineup)) {
        return Response.json({ error: "formation, tactical_style, and lineup are required" }, { status: 400 });
      }
      try {
        const member = getWorldMemberClub(req.params.worldId!, auth.userId);
        if (!member || !member.clubId) {
          return Response.json({ error: "select a club before saving tactics" }, { status: 409 });
        }
        const resolved = await saveService.resolveSquadId(member.saveId, member.clubId);
        if (!resolved) return Response.json({ error: "club not found in this world" }, { status: 404 });
        const squad = await saveService.getSquad(member.saveId, resolved.leagueSlug, resolved.clubSlug);
        if (!squad) return Response.json({ error: "club data not found" }, { status: 404 });
        const rosterIds = new Set(squad.players.map((player) => String(player.id)));
        if (body.lineup.some((id) => typeof id !== "string" || !rosterIds.has(id))) {
          return Response.json({ error: "starting XI contains a player outside your club squad" }, { status: 400 });
        }
        return Response.json(saveWorldMemberTactics({
          worldId: req.params.worldId!,
          userId: auth.userId,
          tactics: body as TacticsSave,
        }));
      } catch (error) {
        return worldError(error);
      }
    }
    return Response.json({ error: "method not allowed" }, { status: 405 });
  },

  "/api/worlds/:worldId/events/stream": async (req: ParamsRequest) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    const worldId = req.params.worldId!;
    if (!getWorldForMember(worldId, auth.userId)) {
      return Response.json({ error: "world not found" }, { status: 404 });
    }

    const headerCursor = Number(req.headers.get("last-event-id") ?? 0);
    const urlCursor = Number(new URL(req.url).searchParams.get("after") ?? 0);
    let cursor = Number.isInteger(headerCursor) && headerCursor > 0
      ? headerCursor
      : Number.isInteger(urlCursor) && urlCursor > 0 ? urlCursor : 0;

    const encoder = new TextEncoder();
    let interval: ReturnType<typeof setInterval> | undefined;
    let closed = false;
    let lastHeartbeat = Date.now();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let unsubscribe: (() => void) | undefined;
        const close = () => {
          if (closed) return;
          closed = true;
          if (interval) clearInterval(interval);
          unsubscribe?.();
          try { controller.close(); } catch { /* stream already closed */ }
        };

        const publish = (event: {
          sequence: number;
          actorUserId: string | null;
          eventType: string;
          payload: unknown;
          idempotencyKey: string;
          createdAt: number;
        }) => {
          if (closed || event.sequence <= cursor) return;
          controller.enqueue(encoder.encode(
            `id: ${event.sequence}\nevent: world\ndata: ${JSON.stringify(event)}\n\n`,
          ));
          cursor = event.sequence;
        };

        controller.enqueue(encoder.encode("retry: 2000\n\n"));
        // Subscribe before reading the durable log to avoid a gap between catch-up
        // and live delivery. Sequence checks deduplicate events seen in both paths.
        unsubscribe = subscribeWorldEvents(worldId, publish);
        try {
          let page: ReturnType<typeof listWorldEvents>;
          do {
            page = listWorldEvents({
              worldId,
              userId: auth.userId,
              afterSequence: cursor,
              limit: 100,
            });
            for (const event of page) publish(event);
          } while (page.length === 100 && !closed);
        } catch {
          close();
          return;
        }

        interval = setInterval(() => {
          if (closed || Date.now() - lastHeartbeat < 15_000) return;
          controller.enqueue(encoder.encode(": keep-alive\n\n"));
          lastHeartbeat = Date.now();
        }, 15_000);
        req.signal.addEventListener("abort", close, { once: true });
      },
      cancel() {
        closed = true;
        if (interval) clearInterval(interval);
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  },

  "/api/worlds/:worldId/events": async (req: ParamsRequest) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    const url = new URL(req.url);
    const after = Number(url.searchParams.get("after") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 100);
    if (!Number.isInteger(after) || after < 0 || !Number.isInteger(limit)) {
      return Response.json({ error: "invalid event cursor" }, { status: 400 });
    }
    try {
      const events = listWorldEvents({
        worldId: req.params.worldId!,
        userId: auth.userId,
        afterSequence: after,
        limit,
      });
      return Response.json({ events, nextAfter: events.at(-1)?.sequence ?? after });
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId/inbox": async (req: ParamsRequest) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    const url = new URL(req.url);
    const limit = Number(url.searchParams.get("limit") ?? 50);
    if (!Number.isInteger(limit)) return Response.json({ error: "invalid inbox limit" }, { status: 400 });
    try {
      const messages = listWorldInbox({
        worldId: req.params.worldId!,
        userId: auth.userId,
        unreadOnly: url.searchParams.get("unread") === "true",
        limit,
      });
      return Response.json({ messages, unreadCount: countUnreadWorldInbox(req.params.worldId!, auth.userId) });
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId/inbox/:messageId/read": async (req: ParamsRequest) => {
    if (req.method !== "POST") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    try {
      const updated = markWorldInboxMessageRead({
        worldId: req.params.worldId!,
        userId: auth.userId,
        messageId: req.params.messageId!,
      });
      return Response.json({ updated });
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId/snapshot": async (req: ParamsRequest) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    try {
      return Response.json(getLatestWorldSnapshot(req.params.worldId!, auth.userId));
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId/my-club": async (req: ParamsRequest) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    try {
      const member = getWorldMemberClub(req.params.worldId!, auth.userId);
      if (!member) return Response.json({ error: "world not found" }, { status: 404 });
      if (member.role === "observer") {
        return Response.json({ error: "observers do not have a managed club", code: "FORBIDDEN" }, { status: 403 });
      }
      if (!member.clubId) {
        return Response.json({ error: "select a club first", code: "CLUB_REQUIRED" }, { status: 409 });
      }
      const resolved = await saveService.resolveSquadId(member.saveId, member.clubId);
      if (!resolved) return Response.json({ error: "club not found in this world" }, { status: 404 });
      const squad = await saveService.getSquad(member.saveId, resolved.leagueSlug, resolved.clubSlug);
      if (!squad) return Response.json({ error: "club data not found" }, { status: 404 });
      return Response.json({ club: squad, leagueSlug: resolved.leagueSlug, clubSlug: resolved.clubSlug });
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId/leagues/:leagueSlug": async (req: ParamsRequest) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    const saveId = getWorldSaveIdForMember(req.params.worldId!, auth.userId);
    if (!saveId) return Response.json({ error: "world not found" }, { status: 404 });
    try {
      const meta = await saveService.getMeta(saveId);
      const leagueSlug = req.params.leagueSlug!;
      const activeSlugs = meta?.activeLeagues?.map((league) => league.leagueSlug) ??
        (meta?.leagueSlug ? [meta.leagueSlug] : []);
      if (!activeSlugs.includes(leagueSlug)) {
        return Response.json({ error: "league is not part of this world" }, { status: 404 });
      }
      const [leagueMeta, standings, fixtures] = await Promise.all([
        saveService.getLeagueMeta(saveId, leagueSlug),
        saveService.getLeagueStandings(saveId, leagueSlug),
        saveService.getAllFixturesForLeague(saveId, leagueSlug),
      ]);
      return Response.json({ leagueSlug, leagueMeta, standings: standings ?? [], fixtures });
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId/days/:date": async (req: ParamsRequest) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    const world = getWorldForMember(req.params.worldId!, auth.userId);
    if (!world) return Response.json({ error: "world not found" }, { status: 404 });
    const date = req.params.date!;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > world.currentDate) {
      return Response.json({ error: "invalid or future world date" }, { status: 400 });
    }
    const saveId = getWorldSaveIdForMember(req.params.worldId!, auth.userId);
    if (!saveId) return Response.json({ error: "world not found" }, { status: 404 });
    try {
      const day = await saveService.resolveDayLog(saveId, date);
      return day ? Response.json(day) : Response.json({ error: "day log not found" }, { status: 404 });
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId/training": async (req: ParamsRequest) => {
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    if (req.method === "GET") {
      try {
        return Response.json(getWorldMemberTraining(req.params.worldId!, auth.userId));
      } catch (error) {
        return worldError(error);
      }
    }
    if (req.method === "PUT") {
      const body = await parseBody<{ intensity?: unknown; minEnergyToTrain?: unknown }>(req);
      if (!body || typeof body.intensity !== "string" || !Number.isInteger(body.minEnergyToTrain)) {
        return Response.json({ error: "intensity and minEnergyToTrain are required" }, { status: 400 });
      }
      try {
        const settings = saveWorldMemberTraining({
          worldId: req.params.worldId!,
          userId: auth.userId,
          settings: {
            intensity: body.intensity as "light" | "normal" | "heavy",
            minEnergyToTrain: body.minEnergyToTrain as number,
          },
        });
        return Response.json(settings);
      } catch (error) {
        return worldError(error);
      }
    }
    return Response.json({ error: "method not allowed" }, { status: 405 });
  },

  "/api/worlds/:worldId/invites": async (req: ParamsRequest) => {
    if (req.method !== "POST") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    const body = await parseBody<{ role?: unknown; expiresInMs?: unknown; maxUses?: unknown }>(req);
    if (!body) return Response.json({ error: "invalid body" }, { status: 400 });
    if (body.role !== undefined && body.role !== "manager" && body.role !== "observer") {
      return Response.json({ error: "invalid invitation role" }, { status: 400 });
    }
    try {
      const invite = createWorldInvite({
        worldId: req.params.worldId!,
        actorUserId: auth.userId,
        role: body.role as "manager" | "observer" | undefined,
        expiresInMs: typeof body.expiresInMs === "number" ? body.expiresInMs : undefined,
        maxUses: typeof body.maxUses === "number" ? body.maxUses : undefined,
      });
      return Response.json(invite, { status: 201 });
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId/club": async (req: ParamsRequest) => {
    if (req.method !== "PATCH") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    const body = await parseBody<{ clubId?: unknown }>(req);
    if (!body || typeof body.clubId !== "string") {
      return Response.json({ error: "clubId is required" }, { status: 400 });
    }
    try {
      return Response.json(await assignWorldClub({ worldId: req.params.worldId!, userId: auth.userId, clubId: body.clubId }));
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId/status": async (req: ParamsRequest) => {
    if (req.method !== "POST") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    const body = await parseBody<{ status?: unknown; expectedRevision?: unknown }>(req);
    if (!body || !["active", "archived"].includes(String(body.status)) || !Number.isInteger(body.expectedRevision)) {
      return Response.json({ error: "status and expectedRevision are required" }, { status: 400 });
    }
    try {
      return Response.json(setWorldStatus({
        worldId: req.params.worldId!,
        actorUserId: auth.userId,
        status: body.status as "active" | "archived",
        expectedRevision: body.expectedRevision as number,
      }));
    } catch (error) {
      return worldError(error);
    }
  },

  "/api/worlds/:worldId/advance": async (req: ParamsRequest) => {
    if (req.method !== "POST") return Response.json({ error: "method not allowed" }, { status: 405 });
    const auth = onlineAuth(req);
    if (auth instanceof Response) return auth;
    const body = await parseBody<{
      expectedRevision?: unknown;
      idempotencyKey?: unknown;
      playedMatch?: unknown;
    }>(req);
    if (!body || typeof body.idempotencyKey !== "string" || !Number.isInteger(body.expectedRevision)) {
      return Response.json({ error: "expectedRevision and idempotencyKey are required" }, { status: 400 });
    }
    if (body.playedMatch !== undefined && !isPlayedMatchRecording(body.playedMatch)) {
      return Response.json({ error: "playedMatch payload failed validation" }, { status: 400 });
    }
    try {
      const result = await advanceSharedWorldDay({
        worldId: req.params.worldId!,
        userId: auth.userId,
        expectedRevision: body.expectedRevision as number,
        idempotencyKey: body.idempotencyKey,
        playedMatch: body.playedMatch as PlayedMatchRecording | undefined,
      });
      return Response.json(result);
    } catch (error) {
      return worldError(error);
    }
  },
};
