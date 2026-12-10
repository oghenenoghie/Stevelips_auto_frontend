"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, downloadCsvExport, formatMoney, statusTone } from "@/lib/api";
import type {
  DealershipOverview,
  StockAgeingReport,
  VehicleMarginsReport,
} from "@/lib/types";

export default function DashboardPage() {
  const { activeTenantId } = useAuth();
  const [overview, setOverview] = useState<DealershipOverview | null>(null);
  const [ageing, setAgeing] = useState<StockAgeingReport | null>(null);
  const [margins, setMargins] = useState<VehicleMarginsReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [registerDateFrom, setRegisterDateFrom] = useState("");
  const [registerDateTo, setRegisterDateTo] = useState("");

  useEffect(() => {
    if (!activeTenantId) return;
    let cancelled = false;

    async function fetchReports() {
      try {
        const [ov, ag, mg] = await Promise.all([
          apiRequest<DealershipOverview>("/reporting/overview/"),
          apiRequest<StockAgeingReport>("/reporting/stock-ageing/").catch(() => null),
          apiRequest<VehicleMarginsReport>("/reporting/vehicle-margins/").catch(() => null),
        ]);
        if (cancelled) return;
        setOverview(ov);
        setAgeing(ag);
        setMargins(mg);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load dashboard reports.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchReports();
    return () => {
      cancelled = true;
    };
  }, [activeTenantId]);

  async function handleExport(path: string, filename: string) {
    setExportMessage(null);
    try {
      await downloadCsvExport(path, filename);
      setExportMessage(`Exported ${filename} (audit event recorded).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export denied or failed.");
    }
  }

  function registerExportPath(path: string) {
    const params = new URLSearchParams();
    if (registerDateFrom) params.set("date_from", registerDateFrom);
    if (registerDateTo) params.set("date_to", registerDateTo);
    const query = params.toString();
    return query ? `${path}?${query}` : path;
  }

  const currency = overview?.tenant.currency || "NGN";
  const maxAgeingCount = Math.max(
    1,
    ...(ageing?.buckets.map((b) => b.count) || [1])
  );

  return (
    <AppShell
      title="Overview & Reports"
      subtitle={
        overview
          ? `${overview.tenant.name} · ${overview.tenant.currency} · ${overview.tenant.timezone}`
          : "Real-time dealership operations snapshot"
      }
      actions={
        <div style={{ display: "flex", gap: 8 }}>
          <button
            id="btn-export-inventory"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() =>
              handleExport(
                registerExportPath("/reporting/exports/inventory.csv"),
                "stevelips-inventory.csv"
              )
            }
          >
            Export Inventory CSV
          </button>
          <button
            id="btn-export-sales"
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              handleExport(
                registerExportPath("/reporting/exports/sales.csv"),
                "stevelips-sales.csv"
              )
            }
          >
            Export Sales CSV
          </button>
        </div>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {exportMessage && <div className="alert alert-success">{exportMessage}</div>}

      {loading && !overview ? (
        <div className="panel">
          <div className="empty-state">Loading dealership metrics...</div>
        </div>
      ) : overview ? (
        <>
          <section className="kpi-grid" aria-label="Key dealership metrics">
            <article className="kpi-card">
              <span className="kpi-label">Active Stock Valuation</span>
              <span className="kpi-value mono">
                {formatMoney(overview.inventory.total_landed_cost, currency)}
              </span>
              <span className="kpi-foot">
                {overview.inventory.active_stock_count} active units ·{" "}
                {overview.inventory.by_status.available || 0} available
              </span>
            </article>

            <article className="kpi-card">
              <span className="kpi-label">Confirmed Sales Value</span>
              <span className="kpi-value mono">
                {formatMoney(overview.sales.total_sales_value, currency)}
              </span>
              <span className="kpi-foot">
                {overview.sales.completed_orders} confirmed / handed-over orders
              </span>
            </article>

            <article className="kpi-card">
              <span className="kpi-label">Payments Collected</span>
              <span className="kpi-value mono">
                {formatMoney(overview.payments.total_collected, currency)}
              </span>
              <span className="kpi-foot">
                Receivables: {formatMoney(overview.payments.outstanding_receivables, currency)}
              </span>
            </article>

            <article className="kpi-card">
              <span className="kpi-label">CRM Pipeline</span>
              <span className="kpi-value num">{overview.crm.conversion_rate_pct}%</span>
              <span className="kpi-foot">
                {overview.crm.won_leads}/{overview.crm.total_leads} leads won ·{" "}
                {overview.crm.total_customers} customers
              </span>
            </article>
          </section>

          <section className="panel" aria-label="Operational register exports">
            <div className="panel-header" style={{ flexWrap: "wrap", gap: 12 }}>
              <div>
                <h2>Operational Registers</h2>
                <div className="topbar-sub">
                  Download customer, invoice and receipt registers for an optional date range
                </div>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
                <label className="field" style={{ margin: 0 }}>
                  <span className="topbar-sub">From</span>
                  <input
                    className="input"
                    type="date"
                    value={registerDateFrom}
                    max={registerDateTo || undefined}
                    onChange={(event) => setRegisterDateFrom(event.target.value)}
                    aria-label="Register export start date"
                  />
                </label>
                <label className="field" style={{ margin: 0 }}>
                  <span className="topbar-sub">To</span>
                  <input
                    className="input"
                    type="date"
                    value={registerDateTo}
                    min={registerDateFrom || undefined}
                    onChange={(event) => setRegisterDateTo(event.target.value)}
                    aria-label="Register export end date"
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setRegisterDateFrom("");
                    setRegisterDateTo("");
                  }}
                >
                  Clear dates
                </button>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: "12px 16px" }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  handleExport(
                    registerExportPath("/reporting/exports/customers.csv"),
                    "stevelips-customers.csv"
                  )
                }
              >
                Export Customers
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  handleExport(
                    registerExportPath("/reporting/exports/invoices.csv"),
                    "stevelips-invoices.csv"
                  )
                }
              >
                Export Invoices
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  handleExport(
                    registerExportPath("/reporting/exports/receipts.csv"),
                    "stevelips-receipts.csv"
                  )
                }
              >
                Export Receipts
              </button>
            </div>
          </section>

          <section className="panel-grid">
            <article className="panel">
              <div className="panel-header">
                <h2>Stock Ageing Distribution</h2>
                <span className="topbar-sub">Unsold inventory by days in stock</span>
              </div>
              <div className="panel-body">
                {ageing ? (
                  <div className="ageing-list">
                    {ageing.buckets.map((bucket) => (
                      <div key={bucket.key} className="ageing-row">
                        <div className="ageing-head">
                          <span>
                            <strong>{bucket.label}</strong> · {bucket.count} vehicles
                          </span>
                          <span className="mono">{formatMoney(bucket.landed_cost, currency)}</span>
                        </div>
                        <div className="ageing-track">
                          <div
                            className="ageing-fill"
                            style={{ width: `${Math.round((bucket.count / maxAgeingCount) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">Stock ageing report unavailable for your role.</div>
                )}
              </div>
            </article>

            <article className="panel">
              <div className="panel-header">
                <h2>Inventory Breakdown by Lifecycle</h2>
                <span className="topbar-sub">{overview.inventory.total_vehicles} total units</span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Lifecycle Status</th>
                      <th className="text-right">Vehicles</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(overview.inventory.by_status).map(([st, count]) => (
                      <tr key={st}>
                        <td>
                          <span className={`badge ${statusTone(st)}`}>{st}</span>
                        </td>
                        <td className="text-right mono">{count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2>Vehicle Gross Margin Analysis</h2>
              {margins && (
                <span className="mono" style={{ fontWeight: 600 }}>
                  Total Gross Margin: {formatMoney(margins.total_gross_margin, currency)}
                </span>
              )}
            </div>
            {margins && margins.sales.length > 0 ? (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order #</th>
                      <th>Vehicle</th>
                      <th>Branch</th>
                      <th>Customer</th>
                      <th className="text-right">Net Sale</th>
                      <th className="text-right">Landed Cost</th>
                      <th className="text-right">Gross Margin</th>
                      <th className="text-right">Margin %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {margins.sales.map((row) => (
                      <tr key={row.sales_order_id}>
                        <td className="mono">{row.order_number}</td>
                        <td>
                          <strong>{row.vehicle}</strong>
                          <div className="topbar-sub mono">{row.stock_number}</div>
                        </td>
                        <td>{row.branch}</td>
                        <td>{row.customer}</td>
                        <td className="text-right mono">{formatMoney(row.net_sale_price, currency)}</td>
                        <td className="text-right mono">{formatMoney(row.landed_cost, currency)}</td>
                        <td className="text-right mono">
                          <strong>{formatMoney(row.gross_margin, currency)}</strong>
                        </td>
                        <td className="text-right mono">{row.margin_pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">No confirmed or handed-over vehicle sales recorded yet.</div>
            )}
          </section>
        </>
      ) : null}
    </AppShell>
  );
}
