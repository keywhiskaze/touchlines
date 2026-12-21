export interface WorldEventMessage {
  sequence: number;
  actorUserId: string | null;
  eventType: string;
  payload: unknown;
  idempotencyKey: string;
  createdAt: number;
}

type Listener = (event: WorldEventMessage) => void;
const listeners = new Map<string, Set<Listener>>();

/** In-process fan-out for connected clients. Durable catch-up remains in SQLite. */
export function publishWorldEvent(worldId: string, event: WorldEventMessage): void {
  const subscribers = listeners.get(worldId);
  if (!subscribers) return;
  for (const listener of subscribers) {
    try { listener(event); } catch { /* one broken client must not block other subscribers */ }
  }
}

export function subscribeWorldEvents(worldId: string, listener: Listener): () => void {
  let subscribers = listeners.get(worldId);
  if (!subscribers) {
    subscribers = new Set<Listener>();
    listeners.set(worldId, subscribers);
  }
  subscribers.add(listener);
  return () => {
    const current = listeners.get(worldId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) listeners.delete(worldId);
  };
}
