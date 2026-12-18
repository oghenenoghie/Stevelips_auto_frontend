"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import type { NotificationItem, PaginatedResponse } from "@/lib/types";

const NAV_ITEMS = [
  { href: "/", label: "Overview & Reports" },
  { href: "/inventory", label: "Vehicle Inventory" },
  { href: "/stock-records", label: "Stock Records & Counts" },
  { href: "/procurement", label: "Procurement & Inspections" },
  { href: "/customers", label: "Customer Management" },
  { href: "/sales", label: "CRM & Sales" },
  { href: "/finance", label: "Invoices, Payments & Receipts" },
  { href: "/documents", label: "Invoice Uploads & Documents" },
  { href: "/admin", label: "Organisation & Staff" },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, activeMembership, activeTenantId, readiness, loading, logout } =
    useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!activeTenantId || !user) return;
    let cancelled = false;

    async function fetchUnread() {
      try {
        const res = await apiRequest<PaginatedResponse<NotificationItem>>(
          "/notifications/?unread=true"
        );
        if (!cancelled) setUnreadCount(res.count);
      } catch {
        // Silent fallback if inbox unavailable
      }
    }

    void fetchUnread();
    return () => {
      cancelled = true;
    };
  }, [activeTenantId, user, pathname]);

  if (loading || !user) {
    return (
      <div
        className="empty-state"
        style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}
      >
        <span>Loading SteveLips Auto workspace...</span>
      </div>
    );
  }

  const dbCheck = readiness?.checks.database;
  const dbOnline = readiness?.status === "ready" && dbCheck?.status === "ok";

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand">
          <div className="brand-mark">SL</div>
          <div>
            <div className="brand-name">SteveLips Auto</div>
            <div className="brand-sub">Dealership Records</div>
          </div>
        </div>

        <div className="nav-section-label">Operations</div>
        <nav className="nav-list">
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link${isActive ? " active" : ""}`}
                style={{ justifyContent: "space-between" }}
              >
                <span>{item.label}</span>
                {item.href === "/documents" && unreadCount > 0 && (
                  <span
                    className="mono"
                    style={{
                      background: "#b88228",
                      color: "#11241e",
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "1px 7px",
                      borderRadius: 999,
                    }}
                  >
                    {unreadCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {activeMembership && (
            <div>
              <div className="nav-section-label" style={{ padding: "0 0 6px" }}>
                Dealership
              </div>
              <div className="topbar-sub" aria-label="Current dealership">
                {activeMembership.tenant_name}
              </div>
            </div>
          )}

          <div className="user-chip">
            <div style={{ minWidth: 0 }}>
              <div className="user-email">{user.email}</div>
              <div className="user-role">
                {activeMembership ? activeMembership.role.replace("_", " ") : "No tenant"}
              </div>
            </div>
            <button
              id="btn-logout"
              type="button"
              className="btn btn-ghost-dark"
              onClick={() => {
                logout();
                router.replace("/login");
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title">
            <h1>{title}</h1>
            {subtitle && <div className="topbar-sub">{subtitle}</div>}
          </div>
          <div className="topbar-meta">
            <div className="db-pill" title="Backend & database readiness">
              <span className={`db-dot${dbOnline ? "" : " offline"}`} />
              <span>
                {dbOnline
                  ? `API Ready · ${dbCheck.provider.toUpperCase()}${
                      dbCheck.latency_ms !== undefined ? ` (${dbCheck.latency_ms}ms)` : ""
                    }`
                  : "API Offline"}
              </span>
            </div>
            {actions}
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
