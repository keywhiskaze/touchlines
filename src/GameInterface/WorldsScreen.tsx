import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Check, Copy, Globe2, Link2, Mail, Plus, RefreshCw, Users } from "lucide-react";

interface WorldSummary {
  id: string;
  name: string;
  status: "lobby" | "active" | "paused" | "archived";
  currentDate: string;
  revision: number;
  role: "owner" | "manager" | "observer";
  clubId: string | null;
  memberCount: number;
  createdAt: number;
  updatedAt: number;
}

interface SaveOption {
  id: string;
  name: string;
  clubName: string;
  leagueName: string;
  currentDate?: string;
}

interface LeagueOption {
  slug: string;
  name: string;
  country: string;
  standings?: Array<{ squadId: string; slug: string; name: string }>;
}

interface WorldPlayer {
  id: string;
  name: string;
  age: number;
  positions: string[];
}

interface WorldStanding {
  squadId: string;
  name: string;
  mp: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  form: string[];
}

interface WorldFixture {
  id: string;
  date: string;
  home: string;
  away: string;
  round: number;
  played: boolean;
  result: { home: number; away: number } | null;
}

interface WorldInboxMessage {
  id: string;
  date: string;
  category: string;
  subject: string;
  preview: string;
  read: boolean;
  createdAt: number;
}

interface WorldDetails {
  inbox: { messages: WorldInboxMessage[]; unreadCount: number };
  club: {
    id: string;
    name: string;
    money?: number;
    finances?: { broadcasting: number; commercial: number; total: number; budget: number; followers: number };
    players: WorldPlayer[];
  };
  leagueSlug: string;
  standings: WorldStanding[];
  fixtures: WorldFixture[];
  tactics: { formation: string; tactical_style: string; lineup: string[] };
  training: { intensity: "light" | "normal" | "heavy"; minEnergyToTrain: number };
}

interface InviteResult {
  token: string;
  expiresAt: number;
  role: "manager" | "observer";
  maxUses: number;
}

interface WorldInboxMessage {
  id: string;
  date: string;
  category: string;
  subject: string;
  preview: string;
  payload: Record<string, unknown>;
  read: boolean;
  createdAt: number;
}

export function WorldsScreen() {
  const { t } = useTranslation();
  const [worlds, setWorlds] = useState<WorldSummary[]>([]);
  const [leagues, setLeagues] = useState<LeagueOption[]>([]);
  const [saves, setSaves] = useState<SaveOption[]>([]);
  const [worldName, setWorldName] = useState("");
  const [selectedSaveId, setSelectedSaveId] = useState("");
  const [joinToken, setJoinToken] = useState("");
  const [invites, setInvites] = useState<Record<string, InviteResult>>({});
  const [worldDetails, setWorldDetails] = useState<Record<string, WorldDetails>>({});
  const [worldInboxes, setWorldInboxes] = useState<Record<string, WorldInboxMessage[]>>({});
  const [worldInboxUnread, setWorldInboxUnread] = useState<Record<string, number>>({});
  const [expandedWorldId, setExpandedWorldId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [onlineAccountRequired, setOnlineAccountRequired] = useState(false);

  const formatMoney = (value: number | undefined) => new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "GBP",
    maximumFractionDigits: 0,
  }).format(value ?? 0);

  const clubs = useMemo(
    () => leagues.flatMap((league) =>
      (league.standings ?? []).map((club) => ({
        id: String(club.squadId),
        name: club.name || club.slug,
        league: league.name,
        country: league.country,
      })),
    ),
    [leagues],
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [worldResponse, leagueResponse, savesResponse] = await Promise.all([
        fetch("/api/worlds"),
        fetch("/api/leagues"),
        fetch("/api/saves"),
      ]);
      if (worldResponse.status === 401 || worldResponse.status === 403) {
        const body = await worldResponse.json().catch(() => ({}));
        if (body.code === "ONLINE_ACCOUNT_REQUIRED" || worldResponse.status === 401) {
          setOnlineAccountRequired(true);
        }
        setWorlds([]);
      } else if (!worldResponse.ok) {
        throw new Error(t("worlds.loadFailed"));
      } else {
        setOnlineAccountRequired(false);
        setWorlds(await worldResponse.json() as WorldSummary[]);
      }
      if (leagueResponse.ok) setLeagues(await leagueResponse.json() as LeagueOption[]);
      if (savesResponse.ok) setSaves(await savesResponse.json() as SaveOption[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.loadFailed"));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const sources = worlds
      .filter((world) => world.status !== "archived")
      .map((world) => {
        const source = new EventSource(
          `/api/worlds/${world.id}/events/stream?after=${world.revision}`,
        );
        source.addEventListener("world", () => {
          void load();
          void refreshWorldInbox(world.id);
        });
        return source;
      });
    return () => sources.forEach((source) => source.close());
  }, [worlds, load]);

  async function request<T>(url: string, method: string, body?: unknown): Promise<T> {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || t("worlds.requestFailed"));
    return data as T;
  }

  async function create() {
    setBusy(true); setError(""); setNotice("");
    try {
      await request<WorldSummary>("/api/worlds", "POST", { name: worldName, saveId: selectedSaveId });
      setWorldName("");
      setNotice(t("worlds.created"));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.requestFailed"));
    } finally { setBusy(false); }
  }

  async function join() {
    setBusy(true); setError(""); setNotice("");
    try {
      await request<WorldSummary>("/api/worlds/join", "POST", { token: joinToken.trim() });
      setJoinToken("");
      setNotice(t("worlds.joined"));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.requestFailed"));
    } finally { setBusy(false); }
  }

  async function makeInvite(world: WorldSummary) {
    setBusy(true); setError(""); setNotice("");
    try {
      const invite = await request<InviteResult>(`/api/worlds/${world.id}/invites`, "POST", {
        role: "manager",
        maxUses: 1,
      });
      setInvites((previous) => ({ ...previous, [world.id]: invite }));
      setNotice(t("worlds.inviteCreated"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.requestFailed"));
    } finally { setBusy(false); }
  }

  async function selectClub(world: WorldSummary, clubId: string) {
    if (!clubId) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await request<WorldSummary>(`/api/worlds/${world.id}/club`, "PATCH", { clubId });
      setNotice(t("worlds.clubSelected"));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.requestFailed"));
    } finally { setBusy(false); }
  }

  async function changeWorldStatus(world: WorldSummary, status: "active" | "paused") {
    setBusy(true); setError(""); setNotice("");
    try {
      await request<WorldSummary>(`/api/worlds/${world.id}/status`, "POST", {
        status,
        expectedRevision: world.revision,
      });
      setNotice(status === "active" ? t("worlds.worldStarted") : t("worlds.worldPaused"));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.requestFailed"));
    } finally { setBusy(false); }
  }

  async function advanceDay(world: WorldSummary) {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await request<{
        currentDate: string;
        matchCount: number;
        eventCount: number;
        replayed: boolean;
      }>(`/api/worlds/${world.id}/advance`, "POST", {
        expectedRevision: world.revision,
        idempotencyKey: crypto.randomUUID(),
      });
      setNotice(t("worlds.dayAdvanced", {
        date: result.currentDate,
        matches: result.matchCount,
      }));
      setWorldDetails((previous) => {
        const next = { ...previous };
        delete next[world.id];
        return next;
      });
      setExpandedWorldId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.requestFailed"));
      await load();
    } finally { setBusy(false); }
  }

  async function openWorldDetails(world: WorldSummary) {
    if (expandedWorldId === world.id) {
      setExpandedWorldId(null);
      return;
    }
    if (worldDetails[world.id]) {
      setExpandedWorldId(world.id);
      return;
    }
    setBusy(true); setError("");
    try {
      const clubData = await request<{
        club: WorldDetails["club"];
        leagueSlug: string;
      }>(`/api/worlds/${world.id}/my-club`, "GET");
      const [leagueData, tactics, training, inbox] = await Promise.all([
        request<{
          standings: WorldStanding[];
          fixtures: WorldFixture[];
        }>(`/api/worlds/${world.id}/leagues/${clubData.leagueSlug}`, "GET"),
        request<WorldDetails["tactics"]>(`/api/worlds/${world.id}/tactics`, "GET"),
        request<WorldDetails["training"]>(`/api/worlds/${world.id}/training`, "GET"),
        request<{ messages: WorldInboxMessage[]; unreadCount: number }>(`/api/worlds/${world.id}/inbox`, "GET"),
      ]);
      setWorldDetails((previous) => ({
        ...previous,
        [world.id]: {
          club: clubData.club,
          leagueSlug: clubData.leagueSlug,
          standings: leagueData.standings,
          fixtures: leagueData.fixtures,
          tactics,
          training,
          inbox,
        },
      }));
      setWorldInboxes((previous) => ({ ...previous, [world.id]: inbox.messages }));
      setWorldInboxUnread((previous) => ({ ...previous, [world.id]: inbox.unreadCount }));
      setExpandedWorldId(world.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.requestFailed"));
    } finally { setBusy(false); }
  }

  async function markInboxMessageRead(worldId: string, messageId: string) {
    try {
      const result = await request<{ updated: boolean }>(
        `/api/worlds/${worldId}/inbox/${encodeURIComponent(messageId)}/read`,
        "POST",
      );
      if (!result.updated) return;
      setWorldInboxes((previous) => ({
        ...previous,
        [worldId]: (previous[worldId] ?? []).map((message) =>
          message.id === messageId ? { ...message, read: true } : message,
        ),
      }));
      setWorldInboxUnread((previous) => ({
        ...previous,
        [worldId]: Math.max(0, (previous[worldId] ?? 0) - 1),
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.requestFailed"));
    }
  }

  async function saveWorldTactics(world: WorldSummary) {
    const details = worldDetails[world.id];
    if (!details) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const saved = await request<WorldDetails["tactics"]>(
        `/api/worlds/${world.id}/tactics`,
        "PUT",
        details.tactics,
      );
      setWorldDetails((previous) => ({
        ...previous,
        [world.id]: { ...previous[world.id]!, tactics: saved },
      }));
      setNotice(t("worlds.tacticsSaved"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.requestFailed"));
    } finally { setBusy(false); }
  }

  async function refreshWorldInbox(worldId: string) {
    try {
      const inbox = await request<WorldDetails["inbox"]>(`/api/worlds/${worldId}/inbox?limit=30`, "GET");
      setWorldDetails((previous) => {
        const details = previous[worldId];
        if (!details) return previous;
        return { ...previous, [worldId]: { ...details, inbox } };
      });
    } catch {
      // A closed or expired session is surfaced by the next explicit request.
    }
  }

  async function markWorldInboxRead(worldId: string, messageId: string) {
    try {
      const result = await request<{ updated: boolean }>(
        `/api/worlds/${worldId}/inbox/${encodeURIComponent(messageId)}/read`,
        "POST",
        {},
      );
      if (!result.updated) {
        await refreshWorldInbox(worldId);
        return;
      }
      setWorldDetails((previous) => {
        const details = previous[worldId];
        if (!details) return previous;
        const messages = details.inbox.messages.map((message) =>
          message.id === messageId ? { ...message, read: true } : message,
        );
        return {
          ...previous,
          [worldId]: {
            ...details,
            inbox: {
              messages,
              unreadCount: Math.max(0, details.inbox.unreadCount - 1),
            },
          },
        };
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.requestFailed"));
    }
  }

  async function saveWorldTraining(world: WorldSummary) {
    const details = worldDetails[world.id];
    if (!details) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const saved = await request<WorldDetails["training"]>(
        `/api/worlds/${world.id}/training`,
        "PUT",
        details.training,
      );
      setWorldDetails((previous) => ({
        ...previous,
        [world.id]: { ...previous[world.id]!, training: saved },
      }));
      setNotice(t("worlds.trainingSaved"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("worlds.requestFailed"));
    } finally { setBusy(false); }
  }

  function updateWorldTraining(worldId: string, patch: Partial<WorldDetails["training"]>) {
    setWorldDetails((previous) => {
      const details = previous[worldId];
      if (!details) return previous;
      return {
        ...previous,
        [worldId]: { ...details, training: { ...details.training, ...patch } },
      };
    });
  }

  function toggleWorldLineupPlayer(worldId: string, playerId: string, selected: boolean) {
    const lineup = worldDetails[worldId]?.tactics.lineup ?? [];
    const next = selected
      ? [...lineup, playerId].slice(0, 11)
      : lineup.filter((id) => id !== playerId);
    updateWorldTactics(worldId, { lineup: next });
  }

  function updateWorldTactics(worldId: string, patch: Partial<WorldDetails["tactics"]>) {
    setWorldDetails((previous) => {
      const details = previous[worldId];
      if (!details) return previous;
      return {
        ...previous,
        [worldId]: { ...details, tactics: { ...details.tactics, ...patch } },
      };
    });
  }

  async function copyInvite(token: string) {
    try {
      await navigator.clipboard.writeText(token);
      setNotice(t("worlds.inviteCopied"));
    } catch {
      setError(t("worlds.copyFailed"));
    }
  }

  return (
    <main className="min-h-screen bg-background text-foreground px-4 py-8 md:px-8">
      <div className="mx-auto max-w-5xl">
        <a href="/start" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary no-underline mb-6">
          <ArrowLeft className="w-4 h-4" /> {t("worlds.back")}
        </a>

        <header className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <Globe2 className="w-7 h-7 text-primary" />
              <h1 className="text-3xl md:text-4xl font-black font-display m-0">{t("worlds.title")}</h1>
            </div>
            <p className="text-muted-foreground max-w-2xl">{t("worlds.subtitle")}</p>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading || busy}
            className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:border-primary disabled:opacity-50">
            <RefreshCw className="w-4 h-4" /> {t("worlds.refresh")}
          </button>
        </header>

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 mb-6 text-sm text-amber-200">
          {t("worlds.phaseNotice")}
        </div>

        {error && <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 mb-4 text-sm">{error}</div>}
        {notice && <div role="status" className="rounded-lg border border-primary/30 bg-primary/10 p-3 mb-4 text-sm">{notice}</div>}

        {onlineAccountRequired ? (
          <section className="rounded-2xl border border-border bg-card p-6">
            <h2 className="text-xl font-bold mb-2">{t("worlds.accountRequired")}</h2>
            <p className="text-muted-foreground mb-0">{t("worlds.accountRequiredDescription")}</p>
          </section>
        ) : (
          <>
            <div className="grid gap-5 md:grid-cols-2 mb-8">
              <section className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Plus className="w-5 h-5 text-primary" />
                  <h2 className="text-lg font-bold m-0">{t("worlds.createTitle")}</h2>
                </div>
                <label className="block text-sm text-muted-foreground mb-1" htmlFor="world-name">{t("worlds.worldName")}</label>
                <input id="world-name" value={worldName} onChange={(e) => setWorldName(e.target.value)}
                  maxLength={48} placeholder={t("worlds.worldNamePlaceholder")}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 mb-3" />
                <label className="block text-sm text-muted-foreground mb-1" htmlFor="world-save">{t("worlds.selectCareer")}</label>
                <select id="world-save" value={selectedSaveId} onChange={(e) => setSelectedSaveId(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 mb-4">
                  <option value="">{t("worlds.selectCareerPlaceholder")}</option>
                  {saves.map((save) => (
                    <option key={save.id} value={save.id}>
                      {save.clubName} · {save.leagueName} · {save.currentDate ?? save.name}
                    </option>
                  ))}
                </select>
                {saves.length === 0 && (
                  <p className="text-xs text-muted-foreground mb-3">{t("worlds.noCareer")}</p>
                )}
                <button type="button" onClick={() => void create()} disabled={busy || worldName.trim().length < 3 || !selectedSaveId}
                  className="w-full rounded-lg bg-primary text-primary-foreground px-4 py-3 font-bold disabled:opacity-50">
                  {t("worlds.createWorld")}
                </button>
              </section>

              <section className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Link2 className="w-5 h-5 text-primary" />
                  <h2 className="text-lg font-bold m-0">{t("worlds.joinTitle")}</h2>
                </div>
                <label className="block text-sm text-muted-foreground mb-1" htmlFor="world-token">{t("worlds.inviteToken")}</label>
                <textarea id="world-token" value={joinToken} onChange={(e) => setJoinToken(e.target.value)}
                  rows={3} placeholder={t("worlds.invitePlaceholder")}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 mb-4 resize-y" />
                <button type="button" onClick={() => void join()} disabled={busy || !joinToken.trim()}
                  className="w-full rounded-lg border border-primary text-primary px-4 py-3 font-bold disabled:opacity-50">
                  {t("worlds.joinWorld")}
                </button>
              </section>
            </div>

            <section>
              <div className="flex items-center gap-2 mb-4">
                <Users className="w-5 h-5 text-primary" />
                <h2 className="text-xl font-bold m-0">{t("worlds.yourWorlds")}</h2>
                <span className="text-xs rounded-full bg-primary/10 text-primary px-2 py-1">{worlds.length}</span>
              </div>
              {loading ? (
                <p className="text-muted-foreground">{t("worlds.loading")}</p>
              ) : worlds.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted-foreground">{t("worlds.empty")}</div>
              ) : (
                <div className="grid gap-4">
                  {worlds.map((world) => (
                    <article key={world.id} className="rounded-xl border border-border bg-card p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                        <div>
                          <h3 className="text-lg font-bold m-0">{world.name}</h3>
                          <p className="text-xs text-muted-foreground mt-1">
                            {t("worlds.date")}: {world.currentDate} · {t("worlds.members")}: {world.memberCount} · {t(`worlds.roles.${world.role}`)}
                          </p>
                        </div>
                        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold">{t(`worlds.status.${world.status}`)}</span>
                      </div>
                      {world.role !== "observer" && (
                        <div className="mb-4">
                          <label className="block text-sm text-muted-foreground mb-1" htmlFor={`club-${world.id}`}>{t("worlds.chooseClub")}</label>
                          <select id={`club-${world.id}`} value={world.clubId ?? ""}
                            onChange={(e) => void selectClub(world, e.target.value)} disabled={busy || world.role === "owner"}
                            className="w-full rounded-lg border border-border bg-background px-3 py-2">
                            <option value="">{t("worlds.chooseClubPlaceholder")}</option>
                            {clubs.map((club) => (
                              <option key={`${club.id}-${club.league}`} value={club.id}>
                                {club.name} · {club.league} ({club.country})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {world.role !== "observer" && world.clubId && (
                        <button type="button" onClick={() => void openWorldDetails(world)} disabled={busy}
                          className="mb-3 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:border-primary disabled:opacity-50">
                          {expandedWorldId === world.id ? t("worlds.closeDashboard") : t("worlds.openDashboard")}
                        </button>
                      )}
                      <div className="flex flex-wrap gap-2 mb-3">
                        {world.role === "owner" && world.status === "lobby" && world.clubId && (
                          <button type="button" onClick={() => void changeWorldStatus(world, "active")} disabled={busy}
                            className="rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm font-bold disabled:opacity-50">
                            {t("worlds.startWorld")}
                          </button>
                        )}
                        {world.role !== "observer" && world.status === "active" && (
                          <button type="button" onClick={() => void advanceDay(world)} disabled={busy}
                            className="rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm font-bold disabled:opacity-50">
                            {t("worlds.advanceDay")}
                          </button>
                        )}
                        {world.role === "owner" && world.status === "paused" && (
                          <button type="button" onClick={() => void changeWorldStatus(world, "active")} disabled={busy}
                            className="rounded-lg bg-primary text-primary-foreground px-4 py-2 text-sm font-bold disabled:opacity-50">
                            {t("worlds.resumeWorld")}
                          </button>
                        )}
                      </div>
                      {expandedWorldId === world.id && worldDetails[world.id] && (
                        <section className="mt-4 rounded-xl border border-border p-4">
                          <div className="flex items-center justify-between gap-3 mb-3">
                            <h4 className="flex items-center gap-2 font-bold m-0">
                              <Mail className="w-4 h-4" /> {t("worlds.inboxTitle")}
                            </h4>
                            <span className="text-xs text-muted-foreground">
                              {t("worlds.unreadCount", { count: worldInboxUnread[world.id] ?? 0 })}
                            </span>
                          </div>
                          {(worldInboxes[world.id] ?? []).length === 0 ? (
                            <p className="text-sm text-muted-foreground m-0">{t("worlds.inboxEmpty")}</p>
                          ) : (
                            <div className="grid gap-2">
                              {(worldInboxes[world.id] ?? []).map((message) => (
                                <article key={message.id} className={`rounded-lg border border-border p-3 ${message.read ? "opacity-70" : "bg-primary/5"}`}>
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <div className="text-sm font-semibold">{message.subject}</div>
                                      <p className="text-xs text-muted-foreground mt-1 mb-1">{message.preview}</p>
                                      <span className="text-[11px] text-muted-foreground">{message.date}</span>
                                    </div>
                                    {!message.read && (
                                      <button type="button" onClick={() => void markInboxMessageRead(world.id, message.id)}
                                        className="shrink-0 inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:border-primary">
                                        <Check className="w-3 h-3" /> {t("worlds.markRead")}
                                      </button>
                                    )}
                                  </div>
                                </article>
                              ))}
                            </div>
                          )}
                        </section>
                        <div className="mt-4 grid gap-4 border-t border-border pt-4 lg:grid-cols-2">
                          <section className="min-w-0">
                            <h4 className="font-bold mb-2">{worldDetails[world.id]!.club.name} · {t("worlds.squad")}</h4>
                            <div className="grid grid-cols-2 gap-2 mb-3 text-xs sm:grid-cols-3">
                              <div className="rounded-lg border border-border p-2">
                                <div className="text-muted-foreground">{t("worlds.cash")}</div>
                                <div className="font-bold tabular-nums">{formatMoney(worldDetails[world.id]!.club.money)}</div>
                              </div>
                              <div className="rounded-lg border border-border p-2">
                                <div className="text-muted-foreground">{t("worlds.budget")}</div>
                                <div className="font-bold tabular-nums">{formatMoney(worldDetails[world.id]!.club.finances?.budget)}</div>
                              </div>
                              <div className="rounded-lg border border-border p-2">
                                <div className="text-muted-foreground">{t("worlds.totalRevenue")}</div>
                                <div className="font-bold tabular-nums">{formatMoney(worldDetails[world.id]!.club.finances?.total)}</div>
                              </div>
                              <div className="rounded-lg border border-border p-2">
                                <div className="text-muted-foreground">{t("worlds.broadcasting")}</div>
                                <div className="font-bold tabular-nums">{formatMoney(worldDetails[world.id]!.club.finances?.broadcasting)}</div>
                              </div>
                              <div className="rounded-lg border border-border p-2">
                                <div className="text-muted-foreground">{t("worlds.commercial")}</div>
                                <div className="font-bold tabular-nums">{formatMoney(worldDetails[world.id]!.club.finances?.commercial)}</div>
                              </div>
                              <div className="rounded-lg border border-border p-2">
                                <div className="text-muted-foreground">{t("worlds.followers")}</div>
                                <div className="font-bold tabular-nums">{(worldDetails[world.id]!.club.finances?.followers ?? 0).toLocaleString()}</div>
                              </div>
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2 mb-3">
                              <label className="text-xs text-muted-foreground">
                                {t("worlds.formation")}
                                <select value={worldDetails[world.id]!.tactics.formation}
                                  onChange={(e) => updateWorldTactics(world.id, { formation: e.target.value })}
                                  disabled={busy}
                                  className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm text-foreground">
                                  {["3-4-3", "3-5-2", "4-1-4-1", "4-2-2-2", "4-2-3-1", "4-3-1-2", "4-3-3", "4-4-2", "4-5-1", "5-3-2"].map((formation) => (
                                    <option key={formation} value={formation}>{formation}</option>
                                  ))}
                                </select>
                              </label>
                              <label className="text-xs text-muted-foreground">
                                {t("worlds.tacticalStyle")}
                                <select value={worldDetails[world.id]!.tactics.tactical_style}
                                  onChange={(e) => updateWorldTactics(world.id, { tactical_style: e.target.value })}
                                  disabled={busy}
                                  className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm text-foreground">
                                  {["balanced", "high_press", "possession", "direct_play", "counter_attack"].map((style) => (
                                    <option key={style} value={style}>{t(`tactics.styles.${style}.label`, { defaultValue: style })}</option>
                                  ))}
                                </select>
                              </label>
                            </div>
                            <button type="button" onClick={() => void saveWorldTactics(world)} disabled={busy}
                              className="mb-3 rounded-lg border border-primary px-3 py-2 text-xs font-bold text-primary disabled:opacity-50">
                              {t("worlds.saveTactics")}
                            </button>
                            <div className="grid gap-2 sm:grid-cols-2 mb-3 rounded-lg border border-border p-3">
                              <label className="text-xs text-muted-foreground">
                                {t("worlds.trainingIntensity")}
                                <select value={worldDetails[world.id]!.training.intensity}
                                  onChange={(e) => updateWorldTraining(world.id, { intensity: e.target.value as "light" | "normal" | "heavy" })}
                                  disabled={busy}
                                  className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm text-foreground">
                                  <option value="light">{t("worlds.trainingLight")}</option>
                                  <option value="normal">{t("worlds.trainingNormal")}</option>
                                  <option value="heavy">{t("worlds.trainingHeavy")}</option>
                                </select>
                              </label>
                              <label className="text-xs text-muted-foreground">
                                {t("worlds.minFitness")}
                                <input type="number" min={0} max={100}
                                  value={worldDetails[world.id]!.training.minEnergyToTrain}
                                  onChange={(e) => updateWorldTraining(world.id, { minEnergyToTrain: Math.max(0, Math.min(100, Number(e.target.value))) })}
                                  disabled={busy}
                                  className="mt-1 w-full rounded-lg border border-border bg-background px-2 py-2 text-sm text-foreground" />
                              </label>
                              <button type="button" onClick={() => void saveWorldTraining(world)} disabled={busy}
                                className="sm:col-span-2 rounded-lg border border-primary px-3 py-2 text-xs font-bold text-primary disabled:opacity-50">
                                {t("worlds.saveTraining")}
                              </button>
                            </div>
                            <div className="mb-3">
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <h5 className="font-semibold text-sm">{t("worlds.startingXI")}</h5>
                                <span className="text-xs text-muted-foreground tabular-nums">
                                  {worldDetails[world.id]!.tactics.lineup.length}/11
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground mb-2">{t("worlds.startingXIHelp")}</p>
                              <div className="max-h-56 overflow-auto rounded-lg border border-border divide-y divide-border">
                                {worldDetails[world.id]!.club.players.map((player) => {
                                  const selected = worldDetails[world.id]!.tactics.lineup.includes(player.id);
                                  return (
                                    <label key={player.id} className="flex items-center gap-2 px-3 py-2 text-xs">
                                      <input type="checkbox" checked={selected}
                                        disabled={busy || (!selected && worldDetails[world.id]!.tactics.lineup.length >= 11)}
                                        onChange={(e) => toggleWorldLineupPlayer(world.id, player.id, e.target.checked)} />
                                      <span className="min-w-0 flex-1 truncate">{player.name}</span>
                                      <span className="text-muted-foreground shrink-0">{player.positions.join("/")}</span>
                                      <span className="text-muted-foreground shrink-0">{player.age}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                            <div className="max-h-72 overflow-auto rounded-lg border border-border">
                              <table className="w-full text-sm">
                                <thead className="sticky top-0 bg-card text-muted-foreground">
                                  <tr><th className="p-2 text-left">{t("worlds.player")}</th><th className="p-2 text-left">{t("worlds.position")}</th><th className="p-2 text-right">{t("worlds.age")}</th></tr>
                                </thead>
                                <tbody>
                                  {worldDetails[world.id]!.club.players.map((player) => (
                                    <tr key={player.id} className="border-t border-border">
                                      <td className="p-2">{player.name}</td>
                                      <td className="p-2 text-muted-foreground">{player.positions.join(", ")}</td>
                                      <td className="p-2 text-right tabular-nums">{player.age}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </section>
                          <section className="min-w-0">
                            <h4 className="font-bold mb-2">{t("worlds.standings")}</h4>
                            <div className="max-h-72 overflow-auto rounded-lg border border-border">
                              <table className="w-full text-xs">
                                <thead className="sticky top-0 bg-card text-muted-foreground">
                                  <tr><th className="p-2 text-left">#</th><th className="p-2 text-left">{t("worlds.club")}</th><th className="p-2 text-right">O</th><th className="p-2 text-right">AV</th><th className="p-2 text-right">P</th></tr>
                                </thead>
                                <tbody>
                                  {worldDetails[world.id]!.standings.map((row, index) => (
                                    <tr key={row.squadId} className={`border-t border-border ${row.squadId === world.clubId ? "bg-primary/10 font-bold" : ""}`}>
                                      <td className="p-2 tabular-nums">{index + 1}</td>
                                      <td className="p-2">{row.name}</td>
                                      <td className="p-2 text-right tabular-nums">{row.mp}</td>
                                      <td className="p-2 text-right tabular-nums">{row.gd}</td>
                                      <td className="p-2 text-right tabular-nums">{row.pts}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                            <h4 className="font-bold mt-4 mb-2">{t("worlds.fixtures")}</h4>
                            <div className="max-h-48 overflow-auto rounded-lg border border-border divide-y divide-border">
                              {[...worldDetails[world.id]!.fixtures].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 12).map((fixture) => (
                                <div key={fixture.id} className="flex items-center justify-between gap-3 p-2 text-xs">
                                  <span className="text-muted-foreground shrink-0">{fixture.date}</span>
                                  <span className="min-w-0 flex-1 text-right truncate">{worldDetails[world.id]!.standings.find((row) => row.squadId === fixture.home)?.name ?? fixture.home}</span>
                                  <strong className="shrink-0 tabular-nums">
                                    {fixture.played && fixture.result ? `${fixture.result.home} - ${fixture.result.away}` : "vs"}
                                  </strong>
                                  <span className="min-w-0 flex-1 truncate">{worldDetails[world.id]!.standings.find((row) => row.squadId === fixture.away)?.name ?? fixture.away}</span>
                                </div>
                              ))}
                            </div>
                            <div className="mt-4">
                              <div className="flex items-center justify-between gap-2 mb-2">
                                <h4 className="font-bold">{t("worlds.inbox")}</h4>
                                <span className="rounded-full bg-primary/10 px-2 py-1 text-xs text-primary tabular-nums">
                                  {worldDetails[world.id]!.inbox.unreadCount} {t("worlds.unread")}
                                </span>
                              </div>
                              <div className="max-h-64 overflow-auto rounded-lg border border-border divide-y divide-border">
                                {worldDetails[world.id]!.inbox.messages.length === 0 ? (
                                  <p className="p-3 text-xs text-muted-foreground">{t("worlds.inboxEmpty")}</p>
                                ) : worldDetails[world.id]!.inbox.messages.map((message) => (
                                  <div key={message.id} className={`p-3 ${message.read ? "opacity-70" : "bg-primary/5"}`}>
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="text-xs font-semibold">{message.subject}</div>
                                        <div className="text-[11px] text-muted-foreground mt-1">{message.date}</div>
                                      </div>
                                      {!message.read && (
                                        <button type="button" onClick={() => void markWorldInboxRead(world.id, message.id)}
                                          className="shrink-0 rounded-md border border-border px-2 py-1 text-[10px] font-semibold">
                                          {t("worlds.markRead")}
                                        </button>
                                      )}
                                    </div>
                                    <p className="text-xs text-muted-foreground mt-2 mb-0">{message.preview}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </section>
                        </div>
                      )}
                      {world.role === "owner" && world.status !== "archived" && (
                        <button type="button" onClick={() => void makeInvite(world)} disabled={busy}
                          className="inline-flex items-center gap-2 rounded-lg border border-primary px-4 py-2 text-sm font-bold text-primary disabled:opacity-50">
                          <Link2 className="w-4 h-4" /> {t("worlds.inviteManager")}
                        </button>
                      )}
                      {invites[world.id] && (
                        <div className="mt-3 rounded-lg bg-background border border-border p-3">
                          <p className="text-xs text-muted-foreground mb-2">{t("worlds.inviteTokenCreated")}</p>
                          <div className="flex items-center gap-2">
                            <code className="min-w-0 flex-1 break-all text-xs">{invites[world.id]!.token}</code>
                            <button type="button" onClick={() => void copyInvite(invites[world.id]!.token)}
                              className="shrink-0 rounded-md border border-border p-2" title={t("worlds.copyInvite")}>
                              <Copy className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
