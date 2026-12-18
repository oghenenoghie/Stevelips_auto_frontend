"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, formatMoney, statusTone } from "@/lib/api";
import type {
  Acquisition,
  Branch,
  Inspection,
  PaginatedResponse,
  Supplier,
  Valuation,
  Vehicle,
} from "@/lib/types";

type Tab = "acquisitions" | "suppliers" | "inspections" | "valuations";

export default function ProcurementPage() {
  const { activeTenantId } = useAuth();
  const [tab, setTab] = useState<Tab>("acquisitions");
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [acquisitions, setAcquisitions] = useState<Acquisition[]>([]);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [valuations, setValuations] = useState<Valuation[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Modals
  const [showSupplierModal, setShowSupplierModal] = useState(false);
  const [showAcqModal, setShowAcqModal] = useState(false);
  const [costTargetAcq, setCostTargetAcq] = useState<Acquisition | null>(null);
  const [showInspModal, setShowInspModal] = useState(false);
  const [findingTargetInsp, setFindingTargetInsp] = useState<Inspection | null>(null);
  const [showValModal, setShowValModal] = useState(false);

  const [supplierForm, setSupplierForm] = useState({
    name: "",
    supplier_type: "local_dealer",
    contact_name: "",
    phone: "",
    email: "",
  });

  const [acqForm, setAcqForm] = useState({
    branch: "",
    supplier: "",
    vehicle: "",
    reference_number: "",
    acquisition_date: "",
    purchase_price: "0.00",
  });

  const [costForm, setCostForm] = useState({
    cost_type: "shipping",
    description: "",
    amount: "0.00",
    incurred_date: "",
    reference: "",
  });

  const [inspForm, setInspForm] = useState({
    vehicle: "",
    overall_condition: "good",
    odometer_reading: "0",
    summary_notes: "",
  });

  const [findingForm, setFindingForm] = useState({
    category: "mechanical",
    item_name: "",
    condition_rating: "pass",
    estimated_repair_cost: "0.00",
    notes: "",
  });

  const [valForm, setValForm] = useState({
    vehicle: "",
    market_value: "0.00",
    estimated_repair_cost: "0.00",
    recommended_asking_price: "0.00",
    minimum_selling_price: "0.00",
    notes: "",
  });

  useEffect(() => {
    if (!activeTenantId) return;
    let cancelled = false;

    async function fetchAll() {
      try {
        const [supR, acqR, inspR, valR, vehR, brR] = await Promise.all([
          apiRequest<PaginatedResponse<Supplier>>("/procurement/suppliers/"),
          apiRequest<PaginatedResponse<Acquisition>>("/procurement/acquisitions/").catch(() => ({
            results: [] as Acquisition[],
          })),
          apiRequest<PaginatedResponse<Inspection>>("/inspections/inspections/"),
          apiRequest<PaginatedResponse<Valuation>>("/inspections/valuations/"),
          apiRequest<PaginatedResponse<Vehicle>>("/inventory/vehicles/"),
          apiRequest<PaginatedResponse<Branch>>("/organization/branches/"),
        ]);
        if (cancelled) return;
        const today = new Date().toISOString().slice(0, 10);
        setSuppliers(supR.results);
        setAcquisitions(acqR.results);
        setInspections(inspR.results);
        setValuations(valR.results);
        setVehicles(vehR.results);
        setBranches(brR.results);
        setAcqForm((p) => ({
          ...p,
          branch: p.branch || brR.results[0]?.id || "",
          supplier: p.supplier || supR.results[0]?.id || "",
          vehicle: p.vehicle || vehR.results[0]?.id || "",
          acquisition_date: p.acquisition_date || today,
        }));
        setCostForm((p) => ({ ...p, incurred_date: p.incurred_date || today }));
        setInspForm((p) => ({ ...p, vehicle: p.vehicle || vehR.results[0]?.id || "" }));
        setValForm((p) => ({ ...p, vehicle: p.vehicle || vehR.results[0]?.id || "" }));
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load procurement data.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchAll();
    return () => {
      cancelled = true;
    };
  }, [activeTenantId, reloadKey]);

  const reload = (msg?: string) => {
    if (msg) setNotice(msg);
    setReloadKey((k) => k + 1);
  };

  async function handleCreateSupplier(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/procurement/suppliers/", {
        method: "POST",
        body: JSON.stringify(supplierForm),
      });
      setShowSupplierModal(false);
      setSupplierForm({ name: "", supplier_type: "local_dealer", contact_name: "", phone: "", email: "" });
      reload("Supplier created.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create supplier.");
    }
  }

  async function handleCreateAcquisition(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/procurement/acquisitions/", {
        method: "POST",
        body: JSON.stringify(acqForm),
      });
      setShowAcqModal(false);
      setAcqForm((p) => ({ ...p, reference_number: "", purchase_price: "0.00" }));
      reload("Acquisition recorded and vehicle landed cost synced.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record acquisition.");
    }
  }

  async function handleAddCost(e: React.FormEvent) {
    e.preventDefault();
    if (!costTargetAcq) return;
    setError(null);
    try {
      await apiRequest(`/procurement/acquisitions/${costTargetAcq.id}/costs/`, {
        method: "POST",
        body: JSON.stringify(costForm),
      });
      setCostTargetAcq(null);
      setCostForm((p) => ({ ...p, description: "", amount: "0.00", reference: "" }));
      reload("Landed cost item added and rolled up to vehicle.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add cost item.");
    }
  }

  async function handleAcqAction(acqId: string, action: "approve" | "receive") {
    setError(null);
    try {
      await apiRequest(`/procurement/acquisitions/${acqId}/${action}/`, {
        method: "POST",
        body: action === "receive" ? JSON.stringify({ keys_count: 2 }) : undefined,
      });
      reload(
        action === "approve"
          ? "Acquisition approved."
          : "Vehicle intake receipt recorded — moved to Inspection."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to ${action} acquisition.`);
    }
  }

  async function handleCreateInspection(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/inspections/inspections/", {
        method: "POST",
        body: JSON.stringify({
          ...inspForm,
          odometer_reading: Number.parseInt(inspForm.odometer_reading, 10) || 0,
        }),
      });
      setShowInspModal(false);
      setInspForm((p) => ({ ...p, summary_notes: "" }));
      reload("Draft inspection started.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start inspection.");
    }
  }

  async function handleAddFinding(e: React.FormEvent) {
    e.preventDefault();
    if (!findingTargetInsp) return;
    setError(null);
    try {
      await apiRequest(`/inspections/inspections/${findingTargetInsp.id}/items/`, {
        method: "POST",
        body: JSON.stringify(findingForm),
      });
      setFindingTargetInsp(null);
      setFindingForm((p) => ({ ...p, item_name: "", estimated_repair_cost: "0.00", notes: "" }));
      reload("Inspection finding added.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add finding.");
    }
  }

  async function handleInspAction(inspId: string, action: "submit" | "approve") {
    setError(null);
    try {
      await apiRequest(`/inspections/inspections/${inspId}/${action}/`, {
        method: "POST",
        body:
          action === "approve"
            ? JSON.stringify({ publish_to_available: true, review_notes: "Approved via portal" })
            : undefined,
      });
      reload(
        action === "submit"
          ? "Inspection submitted for review."
          : "Inspection approved and vehicle published to Available stock."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to ${action} inspection.`);
    }
  }

  async function handleCreateValuation(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/inspections/valuations/", {
        method: "POST",
        body: JSON.stringify(valForm),
      });
      setShowValModal(false);
      reload("Valuation created.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create valuation.");
    }
  }

  async function handleApproveValuation(valId: string) {
    setError(null);
    try {
      await apiRequest(`/inspections/valuations/${valId}/approve/`, {
        method: "POST",
        body: JSON.stringify({ apply_asking_price: true }),
      });
      reload("Valuation approved and asking price applied to vehicle.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to approve valuation.");
    }
  }

  const supplierMap = new Map(suppliers.map((s) => [s.id, s.name]));
  const vehicleMap = new Map(
    vehicles.map((v) => [v.id, `${v.stock_number} · ${v.year} ${v.make} ${v.model}`])
  );

  return (
    <AppShell
      title="Procurement, Inspections & Valuations"
      subtitle="Acquisition landed costs, intake receipts, condition reports, and showroom pricing"
      actions={
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowSupplierModal(true)}
          >
            + Supplier
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowAcqModal(true)}
          >
            + Acquisition
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowInspModal(true)}
          >
            + Inspection
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowValModal(true)}
          >
            + Valuation
          </button>
        </div>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="filter-pills">
        {(
          [
            ["acquisitions", `Acquisitions (${acquisitions.length})`],
            ["suppliers", `Suppliers (${suppliers.length})`],
            ["inspections", `Inspections (${inspections.length})`],
            ["valuations", `Valuations (${valuations.length})`],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`pill${tab === key ? " active" : ""}`}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <section className="panel">
        {loading ? (
          <div className="empty-state">Loading procurement &amp; inspection records...</div>
        ) : tab === "acquisitions" ? (
          acquisitions.length === 0 ? (
            <div className="empty-state">No acquisitions recorded yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ref #</th>
                    <th>Vehicle</th>
                    <th>Supplier</th>
                    <th>Status</th>
                    <th className="text-right">Purchase Price</th>
                    <th className="text-right">Landed Cost</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {acquisitions.map((a) => (
                    <tr key={a.id}>
                      <td className="mono" style={{ fontWeight: 600 }}>
                        {a.reference_number}
                      </td>
                      <td>{vehicleMap.get(a.vehicle) || a.vehicle}</td>
                      <td>{supplierMap.get(a.supplier) || a.supplier}</td>
                      <td>
                        <span className={`badge ${statusTone(a.status)}`}>{a.status}</span>
                      </td>
                      <td className="text-right mono">{formatMoney(a.purchase_price, a.currency)}</td>
                      <td className="text-right mono">
                        <strong>{formatMoney(a.total_landed_cost, a.currency)}</strong>
                        <div className="topbar-sub">{a.costs.length} cost items</div>
                      </td>
                      <td className="text-right">
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setCostTargetAcq(a)}
                          >
                            + Cost
                          </button>
                          {a.status === "draft" && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleAcqAction(a.id, "approve")}
                            >
                              Approve
                            </button>
                          )}
                          {a.status === "approved" && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleAcqAction(a.id, "receive")}
                            >
                              Receive Vehicle
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "suppliers" ? (
          suppliers.length === 0 ? (
            <div className="empty-state">No suppliers configured yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Supplier Name</th>
                    <th>Type</th>
                    <th>Contact</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {suppliers.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.name}</strong>
                      </td>
                      <td style={{ textTransform: "capitalize" }}>
                        {s.supplier_type.replace("_", " ")}
                      </td>
                      <td>
                        <div>{s.contact_name || "—"}</div>
                        <div className="topbar-sub">{s.phone || s.email || "—"}</div>
                      </td>
                      <td>
                        <span className={`badge ${s.is_active ? "badge-success" : "badge-neutral"}`}>
                          {s.is_active ? "active" : "inactive"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "inspections" ? (
          inspections.length === 0 ? (
            <div className="empty-state">No vehicle inspections recorded yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Vehicle</th>
                    <th>Inspector</th>
                    <th>Condition</th>
                    <th>Status</th>
                    <th className="text-right">Est. Repairs</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {inspections.map((insp) => (
                    <tr key={insp.id}>
                      <td>
                        <strong>{vehicleMap.get(insp.vehicle) || insp.vehicle}</strong>
                        <div className="topbar-sub">{insp.items.length} findings</div>
                      </td>
                      <td>{insp.inspector_email}</td>
                      <td style={{ textTransform: "capitalize" }}>{insp.overall_condition}</td>
                      <td>
                        <span className={`badge ${statusTone(insp.status)}`}>{insp.status}</span>
                      </td>
                      <td className="text-right mono">
                        {formatMoney(insp.recommended_repairs_cost)}
                      </td>
                      <td className="text-right">
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          {insp.status === "draft" && (
                            <>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setFindingTargetInsp(insp)}
                              >
                                + Finding
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handleInspAction(insp.id, "submit")}
                              >
                                Submit
                              </button>
                            </>
                          )}
                          {insp.status === "submitted" && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleInspAction(insp.id, "approve")}
                            >
                              Approve &amp; Publish
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : valuations.length === 0 ? (
          <div className="empty-state">No valuations recorded yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Valued By</th>
                  <th>Status</th>
                  <th className="text-right">Market Value</th>
                  <th className="text-right">Asking / Min</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {valuations.map((val) => (
                  <tr key={val.id}>
                    <td>
                      <strong>{vehicleMap.get(val.vehicle) || val.vehicle}</strong>
                    </td>
                    <td>{val.valued_by_email}</td>
                    <td>
                      <span className={`badge ${statusTone(val.status)}`}>{val.status}</span>
                    </td>
                    <td className="text-right mono">{formatMoney(val.market_value, val.currency)}</td>
                    <td className="text-right mono">
                      <strong>{formatMoney(val.recommended_asking_price, val.currency)}</strong>
                      <div className="topbar-sub">
                        Min: {formatMoney(val.minimum_selling_price, val.currency)}
                      </div>
                    </td>
                    <td className="text-right">
                      {val.status === "draft" ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleApproveValuation(val.id)}
                        >
                          Approve &amp; Apply
                        </button>
                      ) : (
                        <span className="topbar-sub">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showSupplierModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleCreateSupplier}>
            <div className="modal-header">
              <h3>Add Supplier</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowSupplierModal(false)}>
                Close
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="procurement-f1">Name</label>
                  <input id="procurement-f1" className="input" required value={supplierForm.name} onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="procurement-f2">Type</label>
                  <select id="procurement-f2" className="select" value={supplierForm.supplier_type} onChange={(e) => setSupplierForm({ ...supplierForm, supplier_type: e.target.value })}>
                    <option value="local_dealer">Local Dealer</option>
                    <option value="auction">Auction</option>
                    <option value="importer">Importer</option>
                    <option value="individual">Individual</option>
                    <option value="trade_in">Trade-In</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="procurement-f3">Contact Name</label>
                  <input id="procurement-f3" className="input" value={supplierForm.contact_name} onChange={(e) => setSupplierForm({ ...supplierForm, contact_name: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="procurement-f4">Phone</label>
                  <input id="procurement-f4" className="input" value={supplierForm.phone} onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowSupplierModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Supplier</button>
            </div>
          </form>
        </div>
      )}

      {showAcqModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleCreateAcquisition}>
            <div className="modal-header">
              <h3>New Vehicle Acquisition</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAcqModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="procurement-f5">Supplier</label>
                  <select id="procurement-f5" className="select" required value={acqForm.supplier} onChange={(e) => setAcqForm({ ...acqForm, supplier: e.target.value })}>
                    {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="procurement-f6">Vehicle</label>
                  <select id="procurement-f6" className="select" required value={acqForm.vehicle} onChange={(e) => setAcqForm({ ...acqForm, vehicle: e.target.value })}>
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.stock_number} — {v.year} {v.make} {v.model}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="procurement-f7">Reference #</label>
                  <input id="procurement-f7" className="input mono" required placeholder="ACQ-2026-002" value={acqForm.reference_number} onChange={(e) => setAcqForm({ ...acqForm, reference_number: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="procurement-f8">Acquisition Date</label>
                  <input id="procurement-f8" type="date" className="input" required value={acqForm.acquisition_date} onChange={(e) => setAcqForm({ ...acqForm, acquisition_date: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="procurement-f9">Purchase Price (NGN)</label>
                  <input id="procurement-f9" className="input mono" required value={acqForm.purchase_price} onChange={(e) => setAcqForm({ ...acqForm, purchase_price: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowAcqModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Record Acquisition</button>
            </div>
          </form>
        </div>
      )}

      {costTargetAcq && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleAddCost}>
            <div className="modal-header">
              <h3>Add Landed Cost · {costTargetAcq.reference_number}</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCostTargetAcq(null)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="procurement-f10">Cost Type</label>
                  <select id="procurement-f10" className="select" value={costForm.cost_type} onChange={(e) => setCostForm({ ...costForm, cost_type: e.target.value })}>
                    <option value="shipping">Shipping / Freight</option>
                    <option value="customs_duty">Customs Duty</option>
                    <option value="clearing">Port Clearing</option>
                    <option value="transport">Inland Transport</option>
                    <option value="repair">Pre-sale Repair</option>
                    <option value="detailing">Detailing</option>
                    <option value="documentation">Documentation</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="procurement-f11">Amount (NGN)</label>
                  <input id="procurement-f11" className="input mono" required value={costForm.amount} onChange={(e) => setCostForm({ ...costForm, amount: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="procurement-f12">Description</label>
                  <input id="procurement-f12" className="input" required value={costForm.description} onChange={(e) => setCostForm({ ...costForm, description: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="procurement-f13">Incurred Date</label>
                  <input id="procurement-f13" type="date" className="input" required value={costForm.incurred_date} onChange={(e) => setCostForm({ ...costForm, incurred_date: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setCostTargetAcq(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Add Cost &amp; Recalculate</button>
            </div>
          </form>
        </div>
      )}

      {showInspModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleCreateInspection}>
            <div className="modal-header">
              <h3>Start Vehicle Inspection</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowInspModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="procurement-f14">Vehicle</label>
                  <select id="procurement-f14" className="select" required value={inspForm.vehicle} onChange={(e) => setInspForm({ ...inspForm, vehicle: e.target.value })}>
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.stock_number} — {v.year} {v.make} {v.model}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="procurement-f15">Overall Condition</label>
                  <select id="procurement-f15" className="select" value={inspForm.overall_condition} onChange={(e) => setInspForm({ ...inspForm, overall_condition: e.target.value })}>
                    <option value="excellent">Excellent</option>
                    <option value="good">Good</option>
                    <option value="fair">Fair</option>
                    <option value="poor">Poor</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="procurement-f16">Odometer (km)</label>
                  <input id="procurement-f16" type="number" className="input" value={inspForm.odometer_reading} onChange={(e) => setInspForm({ ...inspForm, odometer_reading: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="procurement-f17">Summary Notes</label>
                  <input id="procurement-f17" className="input" value={inspForm.summary_notes} onChange={(e) => setInspForm({ ...inspForm, summary_notes: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowInspModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Start Inspection</button>
            </div>
          </form>
        </div>
      )}

      {findingTargetInsp && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleAddFinding}>
            <div className="modal-header">
              <h3>Add Inspection Finding</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFindingTargetInsp(null)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="procurement-f18">Category</label>
                  <select id="procurement-f18" className="select" value={findingForm.category} onChange={(e) => setFindingForm({ ...findingForm, category: e.target.value })}>
                    <option value="mechanical">Mechanical</option>
                    <option value="bodywork">Bodywork</option>
                    <option value="interior">Interior</option>
                    <option value="tyres">Tyres</option>
                    <option value="electrical">Electrical</option>
                    <option value="documents">Documents</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="procurement-f19">Rating</label>
                  <select id="procurement-f19" className="select" value={findingForm.condition_rating} onChange={(e) => setFindingForm({ ...findingForm, condition_rating: e.target.value })}>
                    <option value="pass">Pass</option>
                    <option value="minor_defect">Minor Defect</option>
                    <option value="major_defect">Major Defect</option>
                    <option value="fail">Fail</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="procurement-f20">Item Name</label>
                  <input id="procurement-f20" className="input" required placeholder="Engine & Gearbox" value={findingForm.item_name} onChange={(e) => setFindingForm({ ...findingForm, item_name: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="procurement-f21">Est. Repair Cost (NGN)</label>
                  <input id="procurement-f21" className="input mono" value={findingForm.estimated_repair_cost} onChange={(e) => setFindingForm({ ...findingForm, estimated_repair_cost: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setFindingTargetInsp(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Finding</button>
            </div>
          </form>
        </div>
      )}

      {showValModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleCreateValuation}>
            <div className="modal-header">
              <h3>Create Vehicle Valuation</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowValModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="procurement-f22">Vehicle</label>
                  <select id="procurement-f22" className="select" required value={valForm.vehicle} onChange={(e) => setValForm({ ...valForm, vehicle: e.target.value })}>
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.stock_number} — {v.year} {v.make} {v.model}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="procurement-f23">Market Value (NGN)</label>
                  <input id="procurement-f23" className="input mono" required value={valForm.market_value} onChange={(e) => setValForm({ ...valForm, market_value: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="procurement-f24">Recommended Asking (NGN)</label>
                  <input id="procurement-f24" className="input mono" required value={valForm.recommended_asking_price} onChange={(e) => setValForm({ ...valForm, recommended_asking_price: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="procurement-f25">Minimum Selling (NGN)</label>
                  <input id="procurement-f25" className="input mono" required value={valForm.minimum_selling_price} onChange={(e) => setValForm({ ...valForm, minimum_selling_price: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowValModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Valuation</button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
