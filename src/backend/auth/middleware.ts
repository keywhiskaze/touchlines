import { readSessionCookie } from "@/backend/auth/cookie";
import { getSessionByToken } from "@/backend/auth/AuthService";
import { isSaveOwner } from "@/backend/auth/saveOwnership";

export interface AuthContext { userId: string; email: string; offline?: boolean }

const LOCAL_USER: AuthContext = {
  userId: "touchlines-local-player",
  email: "Yerel kariyer",
  offline: true,
};

/**
 * Anonymous offline careers are restricted to loopback requests. A remotely
 * accessible server must use individual authenticated accounts so players
 * cannot share one anonymous identity or read one another's saves.
 */
function isOfflineMode(): boolean {
  return process.env.TOUCHLINES_OFFLINE_MODE !== "false";
}

function isLoopbackRequest(req: Request): boolean {
  const hostname = new URL(req.url).hostname.toLowerCase();
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

export function getAuth(req: Request): AuthContext | null {
  if (isOfflineMode() && isLoopbackRequest(req)) return LOCAL_USER;
  const token = readSessionCookie(req);
  if (!token) return null;
  const result = getSessionByToken(token);
  if (!result) return null;
  return { userId: result.user.id, email: result.user.email, offline: false };
}

export function requireAuth(req: Request): AuthContext | Response {
  const auth = getAuth(req);
  if (!auth) return Response.json({ error: "unauthorized" }, { status: 401 });
  return auth;
}

export function requireSaveOwner(req: Request, saveId: string): AuthContext | Response {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  if (!isSaveOwner(saveId, auth.userId)) {
    return Response.json({ error: "save not found" }, { status: 404 });
  }
  return auth;
}
