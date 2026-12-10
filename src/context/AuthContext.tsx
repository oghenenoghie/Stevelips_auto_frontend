"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  apiRequest,
  clearStoredSession,
  getStoredTokens,
  setStoredTenantId,
  setStoredTokens,
} from "@/lib/api";
import type { CurrentUser, MembershipSummary, ReadinessResponse } from "@/lib/types";

interface AuthContextValue {
  user: CurrentUser | null;
  activeMembership: MembershipSummary | null;
  activeTenantId: string | null;
  readiness: ReadinessResponse | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  selectTenant: (tenantId: string) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [activeTenantId, setActiveTenantId] = useState<string | null>(null);
  const [readiness, setReadiness] = useState<ReadinessResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const { access, tenantId } = getStoredTokens();
    if (!access) {
      setUser(null);
      setActiveTenantId(null);
      setLoading(false);
      return;
    }

    try {
      const me = await apiRequest<CurrentUser>("/auth/me/", { tenantId: null });
      setUser(me);
      const activeMemberships = me.memberships.filter((m) => m.is_active);
      const validStored = activeMemberships.find((m) => m.tenant_id === tenantId);
      const chosen = validStored?.tenant_id || activeMemberships[0]?.tenant_id || null;
      setActiveTenantId(chosen);
      setStoredTenantId(chosen);
    } catch {
      clearStoredSession();
      setUser(null);
      setActiveTenantId(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      const [readyResult, meResult] = await Promise.allSettled([
        apiRequest<ReadinessResponse>("/health/ready/", { skipAuth: true }),
        getStoredTokens().access
          ? apiRequest<CurrentUser>("/auth/me/", { tenantId: null })
          : Promise.resolve(null),
      ]);

      if (cancelled) return;

      if (readyResult.status === "fulfilled") {
        setReadiness(readyResult.value);
      } else {
        setReadiness(null);
      }

      if (meResult.status === "fulfilled" && meResult.value) {
        const me = meResult.value;
        const { tenantId } = getStoredTokens();
        setUser(me);
        const activeMemberships = me.memberships.filter((m) => m.is_active);
        const validStored = activeMemberships.find((m) => m.tenant_id === tenantId);
        const chosen = validStored?.tenant_id || activeMemberships[0]?.tenant_id || null;
        setActiveTenantId(chosen);
        setStoredTenantId(chosen);
      } else if (meResult.status === "rejected") {
        clearStoredSession();
        setUser(null);
        setActiveTenantId(null);
      }
      setLoading(false);
    }

    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const tokens = await apiRequest<{ access: string; refresh: string }>("/auth/token/", {
        method: "POST",
        skipAuth: true,
        body: JSON.stringify({ email, password }),
      });
      setStoredTokens(tokens.access, tokens.refresh);
      await refreshUser();
    },
    [refreshUser]
  );

  const logout = useCallback(() => {
    clearStoredSession();
    setUser(null);
    setActiveTenantId(null);
  }, []);

  const selectTenant = useCallback((tenantId: string) => {
    setActiveTenantId(tenantId);
    setStoredTenantId(tenantId);
  }, []);

  const activeMembership =
    user?.memberships.find((m) => m.tenant_id === activeTenantId) || null;

  return (
    <AuthContext.Provider
      value={{
        user,
        activeMembership,
        activeTenantId,
        readiness,
        loading,
        login,
        logout,
        selectTenant,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
