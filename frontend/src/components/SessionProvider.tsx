"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { api, authApi } from "../api";
import type { SessionUser } from "../types";

type SessionContextValue = {
  user: SessionUser | null;
  checking: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checking, setChecking] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const sessionUser = await authApi.me();
      setUser(sessionUser);
    } catch {
      setUser(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const publicPage = pathname === "/" || pathname === "/login" || pathname === "/register";
    if (publicPage || user) {
      queueMicrotask(() => {
        if (active) setChecking(false);
      });
    } else if (localStorage.getItem("access_token")) {
      void authApi.me().then(sessionUser => {
        if (active) setUser(sessionUser);
      }).catch(() => {
        if (active) setUser(null);
      }).finally(() => {
        if (active) setChecking(false);
      });
    } else {
      queueMicrotask(() => {
        if (active) setChecking(false);
      });
    }
    return () => { active = false; };
  }, [pathname, user]);

  const logout = useCallback(async () => {
    const refreshToken = localStorage.getItem("refresh_token");
    try {
      if (refreshToken) await api("/api/v1/auth/logout", { method: "POST", body: JSON.stringify({ refresh_token: refreshToken }) });
    } catch (error) {
      console.error("Could not revoke the current session:", error);
    } finally {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      setUser(null);
    }
  }, []);

  const value = useMemo(() => ({ user, checking, refreshUser, logout }), [user, checking, refreshUser, logout]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession must be used within SessionProvider");
  return context;
}
