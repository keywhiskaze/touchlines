import { useEffect, useState, type ReactNode } from "react";

export interface CurrentUser {
  id: string;
  email: string;
  offline?: boolean;
}

type GateState = "loading" | "ready";

export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>("loading");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then((response) => {
        if (cancelled) return;
        if (response.ok) setState("ready");
        else window.location.replace("/login");
      })
      .catch(() => {
        if (!cancelled) window.location.replace("/login");
      });
    return () => { cancelled = true; };
  }, []);

  if (state !== "ready") return null;
  return <>{children}</>;
}

export async function fetchCurrentUser(): Promise<CurrentUser | null> {
  try {
    const response = await fetch("/api/auth/me");
    if (!response.ok) return null;
    return await response.json() as CurrentUser;
  } catch {
    return null;
  }
}

export async function logout(): Promise<void> {
  const user = await fetchCurrentUser();
  if (user?.offline) {
    window.location.href = "/start";
    return;
  }
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } finally {
    window.location.href = "/login";
  }
}
