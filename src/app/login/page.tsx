"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";

export default function LoginPage() {
  const { user, readiness, login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("owner@stevelipsauto.ng");
  const [password, setPassword] = useState("DemoPass123!");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      router.replace("/");
    }
  }, [user, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await login(email.trim(), password);
      router.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Unable to connect to the API server.");
    } finally {
      setSubmitting(false);
    }
  }

  const dbCheck = readiness?.checks.database;
  const dbOnline = readiness?.status === "ready" && dbCheck?.status === "ok";

  return (
    <div className="login-page">
      <section className="login-hero">
        <div>
          <div className="brand" style={{ borderBottom: "none", padding: 0, marginBottom: 44 }}>
            <div className="brand-mark">SL</div>
            <div>
              <div className="brand-name">SteveLips Auto</div>
              <div className="brand-sub">Dealership Operations · Nigeria (NGN)</div>
            </div>
          </div>

          <h1>Every vehicle, branch, and naira reconciled in one ledger.</h1>
          <p>
            Multi-tenant dealership management covering acquisition landed costs, inspections,
            double-selling-safe reservations, idempotent payments, and immutable double-entry
            accounting on Neon PostgreSQL.
          </p>

          <div className="login-highlights">
            <div className="login-highlight-item">
              <strong>Strict Tenant &amp; Branch Isolation</strong>
              <span>Membership-derived RBAC across inventory, sales, files, and exports.</span>
            </div>
            <div className="login-highlight-item">
              <strong>Immutable Accounting Ledger</strong>
              <span>Balanced double-entry journals, reversing entries, and period locks.</span>
            </div>
            <div className="login-highlight-item">
              <strong>Double-Selling Protection</strong>
              <span>Row-locked reservations and PostgreSQL partial unique constraints.</span>
            </div>
            <div className="login-highlight-item">
              <strong>Neon Serverless PostgreSQL</strong>
              <span>Pooled runtime traffic with direct migration endpoints and audit logs.</span>
            </div>
          </div>
        </div>

        <div className="topbar-meta">
          <div
            className="db-pill"
            style={{
              background: "rgba(255,255,255,0.08)",
              borderColor: "rgba(255,255,255,0.14)",
              color: "#d9e7e0",
            }}
          >
            <span className={`db-dot${dbOnline ? "" : " offline"}`} />
            <span>
              {dbOnline
                ? `Backend Connected · ${dbCheck.provider.toUpperCase()} (${dbCheck.latency_ms}ms)`
                : "Backend API unreachable — start Django on port 8000"}
            </span>
          </div>
        </div>
      </section>

      <section className="login-form-wrap">
        <form className="login-card" onSubmit={handleSubmit}>
          <div>
            <h2>Sign in to your dealership</h2>
            <p className="topbar-sub" style={{ marginTop: 4 }}>
              Authenticate with your staff email and password.
            </p>
          </div>

          {error && <div className="alert alert-error">{error}</div>}

          <div className="field">
            <label htmlFor="login-email">Work Email</label>
            <input
              id="login-email"
              type="email"
              className="input"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              className="input"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button
            id="btn-login-submit"
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
            style={{ width: "100%", padding: "10px 14px" }}
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>

          <div className="demo-box">
            <strong>Local / Staging Demo Account:</strong> Run{" "}
            <span className="mono">make seed-demo</span> in the repository root, then sign in with{" "}
            <span className="mono">owner@stevelipsauto.ng</span> /{" "}
            <span className="mono">DemoPass123!</span>.
          </div>
        </form>
      </section>
    </div>
  );
}
