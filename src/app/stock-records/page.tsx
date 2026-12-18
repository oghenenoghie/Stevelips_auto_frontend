"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, downloadCsvExport, formatMoney, statusTone } from "@/lib/api";
import type {
  Branch,
  DocumentChecklist,
  PaginatedResponse,
  StockAgingReport,
  StockCountRecord,
  Vehicle,
  VehicleCostRecord,
  VehicleCostSummary,
  VehicleHistoryRecord,
} from "@/lib/types";

type Tab = "vehicle" | "documents" | "count" | "reports";

const COST_TYPES = [
  ["repair", "Repair"],
  ["parts", "Parts"],
  ["detailing", "Detailing / Cleaning"],
  ["inspection", "Inspection"],
  ["registration", "Registration / Licensing"],
  ["transport", "Transport"],
  ["other", "Other"],
] as const;

const HISTORY_TYPES = [
  ["repair", "Repair"],
  ["damage", "Damage noted"],
  ["service", "Service"],
  ["odometer", "Odometer reading"],
  ["accessory", "Accessory added or removed"],
  ["note", "Note"],
] as const;

const DOC_LABELS: Record<string, string> = {
  title: "Title / Ownership",
  customs_duty: "Customs Duty Certificate",
  inspection_report: "Inspection Report",
  bill_of_lading: "Bill of Lading",
  insurance: "Insurance",
  other: "Other",
};

// Read inside event handlers only: Next prerenders this page, so no clock reads at render time.
const todayIso = () => new Date().toISOString().slice(0, 10);
const label = (pairs: readonly (readonly [string, string])[], key: string) =>
  pairs.find(([k]) => k === key)?.[1] ?? key;

export default function StockRecordsPage() {
  const { activeTenantId } = useAuth();
  const [tab, setTab] = useState<Tab>("vehicle");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // ---- vehicle records
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Vehicle[]>([]);
  const [vehicle, setVehicle] = useState<Vehicle | null>(null);
  const [costs, setCosts] = useState<VehicleCostRecord[]>([]);
  const [summary, setSummary] = useState<VehicleCostSummary | null>(null);
  const [history, setHistory] = useState<VehicleHistoryRecord[]>([]);
  const [details, setDetails] = useState({ plate_number: "", key_count: "1", location: "" });
  const [costForm, setCostForm] = useState({
    cost_type: "repair",
    description: "",
    vendor: "",
    amount: "",
    incurred_date: "",
    reference: "",
  });
  const [historyForm, setHistoryForm] = useState({
    entry_type: "note",
    occurred_on: "",
    description: "",
    odometer: "",
  });

  // ---- checklist, counts, reports
  const [checklist, setChecklist] = useState<DocumentChecklist | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [counts, setCounts] = useState<StockCountRecord[]>([]);
  const [activeCount, setActiveCount] = useState<StockCountRecord | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [countBranch, setCountBranch] = useState("");
  const [scanCode, setScanCode] = useState("");
  const [aging, setAging] = useState<StockAgingReport | null>(null);

  const fail = (err: unknown, fallback: string) =>
    setError(err instanceof Error ? err.message : fallback);

  const loadVehicle = useCallback(async (v: Vehicle) => {
    setVehicle(v);
    setDetails({
      plate_number: v.plate_number ?? "",
      key_count: String(v.key_count ?? 1),
      location: v.location ?? "",
    });
    try {
      const [c, s, h] = await Promise.all([
        apiRequest<PaginatedResponse<VehicleCostRecord>>(`/inventory/vehicles/${v.id}/costs/`),
        apiRequest<VehicleCostSummary>(`/inventory/vehicles/${v.id}/cost-summary/`),
        apiRequest<PaginatedResponse<VehicleHistoryRecord>>(`/inventory/vehicles/${v.id}/history/`),
      ]);
      setCosts(c.results);
      setSummary(s);
      setHistory(h.results);
    } catch (err) {
      fail(err, "Could not load vehicle records.");
    }
  }, []);

  useEffect(() => {
    if (!activeTenantId) return;
    const timer = setTimeout(() => {
      apiRequest<PaginatedResponse<Vehicle>>(
        `/inventory/vehicles/?page_size=10${query ? `&q=${encodeURIComponent(query)}` : ""}`
      )
        .then((r) => setMatches(r.results))
        .catch(() => setMatches([]));
    }, 250);
    return () => clearTimeout(timer);
  }, [activeTenantId, query]);

  useEffect(() => {
    if (!activeTenantId) return;
    if (tab === "documents") {
      apiRequest<DocumentChecklist>("/inventory/document-checklist/")
        .then(setChecklist)
        .catch((e) => fail(e, "Could not load the document checklist."));
    }
    if (tab === "count") {
      apiRequest<{ results: StockCountRecord[] }>("/inventory/stock-counts/")
        .then((r) => setCounts(r.results))
        .catch((e) => fail(e, "Could not load stock counts."));
      apiRequest<PaginatedResponse<Branch>>("/organization/branches/")
        .then((r) => {
          setBranches(r.results);
          setCountBranch((cur) => cur || r.results[0]?.id || "");
        })
        .catch(() => setBranches([]));
    }
    if (tab === "reports") {
      apiRequest<StockAgingReport>("/inventory/reports/stock-aging/")
        .then(setAging)
        .catch((e) => fail(e, "Could not load the aging report."));
    }
  }, [activeTenantId, tab]);

  async function run(action: () => Promise<void>, success?: string) {
    setError(null);
    setNotice(null);
    try {
      await action();
      if (success) setNotice(success);
    } catch (err) {
      fail(err, "Something went wrong.");
    }
  }

  const saveDetails = () =>
    run(async () => {
      if (!vehicle) return;
      const updated = await apiRequest<Vehicle>(`/inventory/vehicles/${vehicle.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          plate_number: details.plate_number.trim().toUpperCase(),
          key_count: Number(details.key_count) || 0,
          location: details.location.trim(),
        }),
      });
      setVehicle(updated);
    }, "Vehicle details saved.");

  const addCost = (e: React.FormEvent) => {
    e.preventDefault();
    return run(async () => {
      if (!vehicle) return;
      await apiRequest(`/inventory/vehicles/${vehicle.id}/costs/`, {
        method: "POST",
        body: JSON.stringify({ ...costForm, incurred_date: costForm.incurred_date || todayIso() }),
      });
      setCostForm({ ...costForm, description: "", vendor: "", amount: "", reference: "" });
      await loadVehicle(vehicle);
    }, "Cost recorded.");
  };

  const voidCost = (cost: VehicleCostRecord) => {
    const reason = window.prompt(`Why is "${cost.description}" being voided?`);
    if (!reason || !vehicle) return;
    return run(async () => {
      await apiRequest(`/inventory/vehicles/${vehicle.id}/costs/${cost.id}/void/`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      await loadVehicle(vehicle);
    }, "Cost voided. The record is kept.");
  };

  const addHistory = (e: React.FormEvent) => {
    e.preventDefault();
    return run(async () => {
      if (!vehicle) return;
      await apiRequest(`/inventory/vehicles/${vehicle.id}/history/`, {
        method: "POST",
        body: JSON.stringify({
          entry_type: historyForm.entry_type,
          occurred_on: historyForm.occurred_on || todayIso(),
          description: historyForm.description,
          odometer: historyForm.odometer ? Number(historyForm.odometer) : null,
        }),
      });
      setHistoryForm({ ...historyForm, description: "", odometer: "" });
      const refreshed = await apiRequest<Vehicle>(`/inventory/vehicles/${vehicle.id}/`);
      await loadVehicle(refreshed);
    }, "History entry added.");
  };

  const openCount = (id: string) =>
    run(async () => {
      setActiveCount(await apiRequest<StockCountRecord>(`/inventory/stock-counts/${id}/`));
    });

  const startCount = () =>
    run(async () => {
      const created = await apiRequest<StockCountRecord>("/inventory/stock-counts/", {
        method: "POST",
        body: JSON.stringify({ branch: countBranch }),
      });
      setActiveCount(created);
      setCounts((cur) => [created, ...cur]);
    }, "Stock count started. Check each vehicle off as you find it.");

  const mark = (code: string, result: "found" | "missing", vehicleId?: string) =>
    run(async () => {
      if (!activeCount) return;
      await apiRequest(`/inventory/stock-counts/${activeCount.id}/scan/`, {
        method: "POST",
        body: JSON.stringify({ code, result, vehicle: vehicleId }),
      });
      setScanCode("");
      setActiveCount(await apiRequest<StockCountRecord>(`/inventory/stock-counts/${activeCount.id}/`));
    });

  const closeCount = () => {
    if (!activeCount) return;
    if (!window.confirm("Close this stock count? Closed counts cannot be changed.")) return;
    return run(async () => {
      const closed = await apiRequest<StockCountRecord>(
        `/inventory/stock-counts/${activeCount.id}/close/`,
        { method: "POST" }
      );
      setActiveCount(closed);
      setCounts((cur) => cur.map((c) => (c.id === closed.id ? closed : c)));
    }, "Stock count closed.");
  };

  const exportRegister = () =>
    run(() => downloadCsvExport("/inventory/reports/register.csv", "inventory-register.csv"));

  const currency = summary?.currency ?? "NGN";
  const visibleChecklist = (checklist?.results ?? []).filter(
    (r) => !onlyMissing || r.missing.length > 0
  );

  return (
    <AppShell
      title="Stock Records & Counts"
      subtitle="Costs, history and papers for each vehicle, physical stock counts, and inventory reports"
      actions={
        <button type="button" className="btn btn-secondary btn-sm" onClick={exportRegister}>
          Download Inventory Register (CSV)
        </button>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="filter-pills">
        {(
          [
            ["vehicle", "Vehicle Records"],
            ["documents", "Document Checklist"],
            ["count", "Stock Count"],
            ["reports", "Aging Report"],
          ] as const
        ).map(([key, text]) => (
          <button
            key={key}
            type="button"
            className={`pill${tab === key ? " active" : ""}`}
            onClick={() => setTab(key)}
          >
            {text}
          </button>
        ))}
      </div>

      {tab === "vehicle" && (
        <>
          <section className="panel">
            <div className="field" style={{ padding: 16 }}>
              <label htmlFor="vehicle-search">Find a vehicle</label>
              <input
                id="vehicle-search"
                className="input"
                placeholder="Stock number, VIN, make or model"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Stock No.</th>
                    <th>Vehicle</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {matches.map((v) => (
                    <tr key={v.id}>
                      <td className="mono">{v.stock_number}</td>
                      <td>
                        {v.year} {v.make} {v.model}
                        <div className="topbar-sub mono">{v.vin}</div>
                      </td>
                      <td>
                        <span className={`badge ${statusTone(v.status)}`}>{v.status}</span>
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => loadVehicle(v)}
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                  {matches.length === 0 && (
                    <tr>
                      <td colSpan={4} className="empty-state">
                        No vehicles found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {vehicle && (
            <>
              <section className="panel" style={{ padding: 16 }}>
                <h3>
                  {vehicle.year} {vehicle.make} {vehicle.model} · {vehicle.stock_number}
                </h3>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor="stockrecords-f1">Plate number</label>
                    <input id="stockrecords-f1"
                      className="input"
                      value={details.plate_number}
                      onChange={(e) => setDetails({ ...details, plate_number: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="stockrecords-f2">Number of keys</label>
                    <input id="stockrecords-f2"
                      className="input"
                      type="number"
                      min={0}
                      value={details.key_count}
                      onChange={(e) => setDetails({ ...details, key_count: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="stockrecords-f3">Location (yard, bay, showroom)</label>
                    <input id="stockrecords-f3"
                      className="input"
                      value={details.location}
                      onChange={(e) => setDetails({ ...details, location: e.target.value })}
                    />
                  </div>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={saveDetails}>
                  Save details
                </button>
                <div className="topbar-sub" style={{ marginTop: 8 }}>
                  Odometer on record: {vehicle.mileage.toLocaleString()} km
                </div>
              </section>

              <section className="panel" style={{ padding: 16 }}>
                <h3>Costs</h3>
                {summary && (
                  <div className="topbar-sub" style={{ marginBottom: 12 }}>
                    Intake cost {formatMoney(summary.intake_cost, currency)} + recorded costs{" "}
                    {formatMoney(summary.additional_costs, currency)} ={" "}
                    <strong>{formatMoney(summary.total_cost, currency)}</strong>
                  </div>
                )}
                <form onSubmit={addCost} className="form-grid">
                  <div className="field">
                    <label htmlFor="stockrecords-f4">Type</label>
                    <select id="stockrecords-f4"
                      className="select"
                      value={costForm.cost_type}
                      onChange={(e) => setCostForm({ ...costForm, cost_type: e.target.value })}
                    >
                      {COST_TYPES.map(([k, t]) => (
                        <option key={k} value={k}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="stockrecords-f5">Description</label>
                    <input id="stockrecords-f5"
                      className="input"
                      required
                      value={costForm.description}
                      onChange={(e) => setCostForm({ ...costForm, description: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="stockrecords-f6">Vendor</label>
                    <input id="stockrecords-f6"
                      className="input"
                      value={costForm.vendor}
                      onChange={(e) => setCostForm({ ...costForm, vendor: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="stockrecords-f7">Amount ({currency})</label>
                    <input id="stockrecords-f7"
                      className="input"
                      required
                      inputMode="decimal"
                      value={costForm.amount}
                      onChange={(e) => setCostForm({ ...costForm, amount: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="stockrecords-f8">Date (blank = today)</label>
                    <input id="stockrecords-f8"
                      className="input"
                      type="date"
                      value={costForm.incurred_date}
                      onChange={(e) => setCostForm({ ...costForm, incurred_date: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="stockrecords-f9">Invoice / receipt no.</label>
                    <input id="stockrecords-f9"
                      className="input"
                      value={costForm.reference}
                      onChange={(e) => setCostForm({ ...costForm, reference: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>&nbsp;</label>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Record cost
                    </button>
                  </div>
                </form>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Description</th>
                        <th className="text-right">Amount</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {costs.map((c) => (
                        <tr key={c.id} style={c.is_void ? { opacity: 0.55 } : undefined}>
                          <td className="mono">{c.incurred_date}</td>
                          <td>{label(COST_TYPES, c.cost_type)}</td>
                          <td>
                            <span style={c.is_void ? { textDecoration: "line-through" } : undefined}>
                              {c.description}
                            </span>
                            <div className="topbar-sub">
                              {[c.vendor, c.reference, c.recorded_by_name].filter(Boolean).join(" · ")}
                              {c.is_void && ` · VOID: ${c.void_reason}`}
                            </div>
                          </td>
                          <td className="text-right mono">{formatMoney(c.amount, currency)}</td>
                          <td className="text-right">
                            {!c.is_void && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => voidCost(c)}
                              >
                                Void
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                      {costs.length === 0 && (
                        <tr>
                          <td colSpan={5} className="empty-state">
                            No costs recorded for this vehicle yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="panel" style={{ padding: 16 }}>
                <h3>History log</h3>
                <form onSubmit={addHistory} className="form-grid">
                  <div className="field">
                    <label htmlFor="stockrecords-f10">Type</label>
                    <select id="stockrecords-f10"
                      className="select"
                      value={historyForm.entry_type}
                      onChange={(e) => setHistoryForm({ ...historyForm, entry_type: e.target.value })}
                    >
                      {HISTORY_TYPES.map(([k, t]) => (
                        <option key={k} value={k}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="stockrecords-f11">Date (blank = today)</label>
                    <input id="stockrecords-f11"
                      className="input"
                      type="date"
                      value={historyForm.occurred_on}
                      onChange={(e) => setHistoryForm({ ...historyForm, occurred_on: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="stockrecords-f12">Odometer (km){historyForm.entry_type === "odometer" ? " *" : ""}</label>
                    <input id="stockrecords-f12"
                      className="input"
                      type="number"
                      min={0}
                      required={historyForm.entry_type === "odometer"}
                      value={historyForm.odometer}
                      onChange={(e) => setHistoryForm({ ...historyForm, odometer: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="stockrecords-f13">What happened</label>
                    <input id="stockrecords-f13"
                      className="input"
                      required
                      value={historyForm.description}
                      onChange={(e) => setHistoryForm({ ...historyForm, description: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>&nbsp;</label>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Add entry
                    </button>
                  </div>
                </form>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Details</th>
                        <th className="text-right">Odometer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((h) => (
                        <tr key={h.id}>
                          <td className="mono">{h.occurred_on}</td>
                          <td>{label(HISTORY_TYPES, h.entry_type)}</td>
                          <td>
                            {h.description}
                            <div className="topbar-sub">{h.recorded_by_name}</div>
                          </td>
                          <td className="text-right mono">
                            {h.odometer !== null ? h.odometer.toLocaleString() : ""}
                          </td>
                        </tr>
                      ))}
                      {history.length === 0 && (
                        <tr>
                          <td colSpan={4} className="empty-state">
                            Nothing logged for this vehicle yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </>
      )}

      {tab === "documents" && (
        <section className="panel">
          <div style={{ padding: 16 }}>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={onlyMissing}
                onChange={(e) => setOnlyMissing(e.target.checked)}
              />
              Show only vehicles with missing documents
            </label>
            {checklist && (
              <div className="topbar-sub" style={{ marginTop: 8 }}>
                {checklist.vehicles_incomplete} of {checklist.vehicles_checked} vehicles in stock are
                missing required documents (
                {checklist.required.map((r) => DOC_LABELS[r] ?? r).join(", ")}).
              </div>
            )}
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Stock No.</th>
                  <th>Vehicle</th>
                  <th>Branch</th>
                  <th>Missing</th>
                </tr>
              </thead>
              <tbody>
                {visibleChecklist.map((r) => (
                  <tr key={r.vehicle_id}>
                    <td className="mono">{r.stock_number}</td>
                    <td>
                      {r.description}
                      <div className="topbar-sub mono">{r.vin}</div>
                    </td>
                    <td>{r.branch_name}</td>
                    <td>
                      {r.missing.length === 0 ? (
                        <span className="badge badge-success">Complete</span>
                      ) : (
                        r.missing.map((m) => (
                          <span key={m} className="badge badge-warn" style={{ marginRight: 4 }}>
                            {DOC_LABELS[m] ?? m}
                          </span>
                        ))
                      )}
                    </td>
                  </tr>
                ))}
                {visibleChecklist.length === 0 && (
                  <tr>
                    <td colSpan={4} className="empty-state">
                      {checklist ? "Every vehicle in stock has its required documents." : "Loading..."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "count" && (
        <>
          <section className="panel" style={{ padding: 16 }}>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="stockrecords-f14">Branch to count</label>
                <select id="stockrecords-f14"
                  className="select"
                  value={countBranch}
                  onChange={(e) => setCountBranch(e.target.value)}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>&nbsp;</label>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!countBranch}
                  onClick={startCount}
                >
                  Start stock count
                </button>
              </div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Branch</th>
                    <th>Status</th>
                    <th>Found / Missing / Unchecked</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {counts.map((c) => (
                    <tr key={c.id}>
                      <td className="mono">{c.reference_number}</td>
                      <td>{c.branch_name}</td>
                      <td>
                        <span className={`badge ${c.status === "open" ? "badge-info" : "badge-neutral"}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="mono">
                        {c.summary.found} / {c.summary.missing} / {c.summary.not_checked}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => openCount(c.id)}
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                  {counts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="empty-state">
                        No stock counts yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {activeCount && (
            <section className="panel" style={{ padding: 16 }}>
              <h3>
                {activeCount.reference_number} · {activeCount.branch_name}
              </h3>
              <div className="topbar-sub" style={{ marginBottom: 12 }}>
                Expected {activeCount.summary.expected} · Found {activeCount.summary.found} · Missing{" "}
                {activeCount.summary.missing} · Not yet checked {activeCount.summary.not_checked} ·
                Found but not on the list {activeCount.summary.unexpected_found}
              </div>
              {activeCount.status === "open" && (
                <form
                  className="form-grid"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (scanCode.trim()) mark(scanCode.trim(), "found");
                  }}
                >
                  <div className="field">
                    <label htmlFor="stockrecords-f15">Stock number, VIN or barcode</label>
                    <input id="stockrecords-f15"
                      className="input"
                      autoFocus
                      value={scanCode}
                      onChange={(e) => setScanCode(e.target.value)}
                      placeholder="Type or scan, then press Enter"
                    />
                  </div>
                  <div className="field">
                    <label>&nbsp;</label>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Mark found
                    </button>
                  </div>
                  <div className="field">
                    <label>&nbsp;</label>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={closeCount}>
                      Close count
                    </button>
                  </div>
                </form>
              )}
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Stock No.</th>
                      <th>Vehicle</th>
                      <th>Result</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(activeCount.lines ?? []).map((l) => (
                      <tr key={l.id}>
                        <td className="mono">{l.stock_number}</td>
                        <td>
                          {l.description}
                          {!l.expected && (
                            <div className="topbar-sub">
                              Not on this branch&apos;s list (system says: {l.system_branch},{" "}
                              {l.system_status})
                            </div>
                          )}
                          {l.note && <div className="topbar-sub">{l.note}</div>}
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              l.result === "found"
                                ? "badge-success"
                                : l.result === "missing"
                                  ? "badge-danger"
                                  : "badge-neutral"
                            }`}
                          >
                            {l.result === "pending" ? "not checked" : l.result}
                          </span>
                        </td>
                        <td className="text-right">
                          {activeCount.status === "open" && l.expected && (
                            <>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => mark(l.stock_number, "found", l.vehicle_id)}
                              >
                                Found
                              </button>{" "}
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => mark(l.stock_number, "missing", l.vehicle_id)}
                              >
                                Missing
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {tab === "reports" && (
        <section className="panel" style={{ padding: 16 }}>
          <h3>How long vehicles have been in stock</h3>
          {aging && (
            <>
              <div className="topbar-sub" style={{ marginBottom: 12 }}>
                Counted in days from when each vehicle was added to the system, as of {aging.as_of}.
              </div>
              <div className="table-wrap" style={{ marginBottom: 16 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Days in stock</th>
                      <th className="text-right">Vehicles</th>
                      <th className="text-right">Total cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(aging.buckets).map(([name, b]) => (
                      <tr key={name}>
                        <td>{name}</td>
                        <td className="text-right mono">{b.count}</td>
                        <td className="text-right mono">{formatMoney(b.total_cost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Stock No.</th>
                      <th>Vehicle</th>
                      <th>Branch</th>
                      <th className="text-right">Days</th>
                      <th className="text-right">Total cost</th>
                      <th className="text-right">Asking price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {aging.results.map((r) => (
                      <tr key={r.vehicle_id}>
                        <td className="mono">{r.stock_number}</td>
                        <td>{r.description}</td>
                        <td>{r.branch_name}</td>
                        <td className="text-right mono">{r.days_in_stock}</td>
                        <td className="text-right mono">{formatMoney(r.total_cost)}</td>
                        <td className="text-right mono">{formatMoney(r.asking_price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {!aging && <div className="empty-state">Loading...</div>}
        </section>
      )}
    </AppShell>
  );
}
