import type { ReactNode } from "react";

/**
 * TouchLines local-first fork.
 * A local career does not require an account, email, or network connection.
 * The backend uses the matching local identity in auth/middleware.ts so
 * existing save ownership and API routes continue to work.
 */
export interface CurrentUser {
  id: string;
  email: string;
  offline?: boolean;
}

const LOCAL_USER: CurrentUser = {
  id: "touchlines-local-player",
  email: "Yerel kariyer",
  offline: true,
};

export function AuthGate({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export async function fetchCurrentUser(): Promise<CurrentUser | null> {
  return LOCAL_USER;
}

export async function logout(): Promise<void> {
  // Offline mode has no account to sign out from. Return to the local save menu.
  window.location.href = "/start";
}
