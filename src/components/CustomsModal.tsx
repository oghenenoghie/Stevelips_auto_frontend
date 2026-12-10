"use client";

import React, { useEffect, useState } from "react";
import { apiRequest, formatMoney } from "@/lib/api";
import type { Vehicle, VehicleCustomsRecord } from "@/lib/types";

interface CustomsModalProps {
  vehicle: Pick<Vehicle, "id" | "stock_number" | "year" | "make" | "model" | "trim" | "vin">;
  onClose: () => void;
  onSaved?: (record: VehicleCustomsRecord) => void;
}

const EMPTY_FORM = {
  country_of_origin: "",
  country_of_export: "",
  port_of_loading: "",
  port_of_entry: "",
  terminal_operator: "",
  shipping_line: "",
  vessel_name: "",
  voyage_number: "",
  bill_of_lading_number: "",
  container_number: "",
  arrival_date: "",
  form_m_number: "",
  paar_number: "",
  sgd_number: "",
  assessment_number: "",
  assessment_date: "",
  hs_code: "",
  customs_duty_certificate_number: "",
  release_order_number: "",
  clearance_date: "",
  cif_value: "0.00",
  exchange_rate: "0.0000",
  import_duty_amount: "0.00",
  surcharge_amount: "0.00",
  levy_amount: "0.00",
  ciss_amount: "0.00",
  etls_amount: "0.00",
  vat_amount: "0.00",
  other_charges_amount: "0.00",
  duty_payment_reference: "",
  duty_payment_date: "",
  clearing_agent_name: "",
  clearing_agent_license: "",
  verification_status: "pending" as "pending" | "verified" | "flagged",
  notes: "",
};

type FormState = typeof EMPTY_FORM;

export function CustomsModal({ vehicle, onClose, onSaved }: CustomsModalProps) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [totalDuty, setTotalDuty] = useState<string>("0.00");
  const [verifiedInfo, setVerifiedInfo] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const data = await apiRequest<VehicleCustomsRecord>(
          `/inventory/vehicles/${vehicle.id}/customs/`
        );
        if (!active) return;
        if (data.exists) {
          setForm({
            country_of_origin: data.country_of_origin || "",
            country_of_export: data.country_of_export || "",
            port_of_loading: data.port_of_loading || "",
            port_of_entry: data.port_of_entry || "",
            terminal_operator: data.terminal_operator || "",
            shipping_line: data.shipping_line || "",
            vessel_name: data.vessel_name || "",
            voyage_number: data.voyage_number || "",
            bill_of_lading_number: data.bill_of_lading_number || "",
            container_number: data.container_number || "",
            arrival_date: data.arrival_date || "",
            form_m_number: data.form_m_number || "",
            paar_number: data.paar_number || "",
            sgd_number: data.sgd_number || "",
            assessment_number: data.assessment_number || "",
            assessment_date: data.assessment_date || "",
            hs_code: data.hs_code || "",
            customs_duty_certificate_number: data.customs_duty_certificate_number || "",
            release_order_number: data.release_order_number || "",
            clearance_date: data.clearance_date || "",
            cif_value: data.cif_value || "0.00",
            exchange_rate: data.exchange_rate || "0.0000",
            import_duty_amount: data.import_duty_amount || "0.00",
            surcharge_amount: data.surcharge_amount || "0.00",
            levy_amount: data.levy_amount || "0.00",
            ciss_amount: data.ciss_amount || "0.00",
            etls_amount: data.etls_amount || "0.00",
            vat_amount: data.vat_amount || "0.00",
            other_charges_amount: data.other_charges_amount || "0.00",
            duty_payment_reference: data.duty_payment_reference || "",
            duty_payment_date: data.duty_payment_date || "",
            clearing_agent_name: data.clearing_agent_name || "",
            clearing_agent_license: data.clearing_agent_license || "",
            verification_status: data.verification_status || "pending",
            notes: data.notes || "",
          });
          setTotalDuty(data.total_duty_paid || "0.00");
          if (data.verified_by_name) {
            setVerifiedInfo(`Verified by ${data.verified_by_name}`);
          }
        }
        setLoading(false);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load customs record.");
        setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [vehicle.id]);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  const computedTotal =
    (Number.parseFloat(form.import_duty_amount) || 0) +
    (Number.parseFloat(form.surcharge_amount) || 0) +
    (Number.parseFloat(form.levy_amount) || 0) +
    (Number.parseFloat(form.ciss_amount) || 0) +
    (Number.parseFloat(form.etls_amount) || 0) +
    (Number.parseFloat(form.vat_amount) || 0) +
    (Number.parseFloat(form.other_charges_amount) || 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        arrival_date: form.arrival_date || null,
        assessment_date: form.assessment_date || null,
        clearance_date: form.clearance_date || null,
        duty_payment_date: form.duty_payment_date || null,
      };
      const saved = await apiRequest<VehicleCustomsRecord>(
        `/inventory/vehicles/${vehicle.id}/customs/`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      );
      setTotalDuty(saved.total_duty_paid || "0.00");
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save customs record.");
    } finally {
      setSaving(false);
    }
  }

  const title = `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim || ""}`.trim();

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal"
        style={{ maxWidth: 880, width: "96vw" }}
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3>Nigeria Customs Service Clearance · {vehicle.stock_number}</h3>
            <div className="topbar-sub">
              {title} · VIN <span className="mono">{vehicle.vin}</span>
              {verifiedInfo ? ` · ${verifiedInfo}` : ""}
            </div>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="modal-body" style={{ maxHeight: "72vh", overflowY: "auto" }}>
          {error && <div className="alert alert-error">{error}</div>}
          {loading ? (
            <div className="topbar-sub" style={{ padding: 24, textAlign: "center" }}>
              Loading customs clearance record…
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div>
                <h4 style={{ margin: "0 0 8px", fontSize: 13, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  1. Import &amp; Shipping Provenance
                </h4>
                <div className="form-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
                  <div className="field">
                    <label>Country of Origin</label>
                    <input className="input" placeholder="United States" value={form.country_of_origin} onChange={(e) => setField("country_of_origin", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Country of Export</label>
                    <input className="input" placeholder="United States" value={form.country_of_export} onChange={(e) => setField("country_of_export", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Port of Loading</label>
                    <input className="input" placeholder="Baltimore, MD" value={form.port_of_loading} onChange={(e) => setField("port_of_loading", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Port of Entry / Command</label>
                    <input className="input" placeholder="Tin Can Island Port Command, Lagos" value={form.port_of_entry} onChange={(e) => setField("port_of_entry", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Terminal Operator</label>
                    <input className="input" placeholder="Five Star Logistics" value={form.terminal_operator} onChange={(e) => setField("terminal_operator", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Shipping Line</label>
                    <input className="input" placeholder="Grimaldi Lines" value={form.shipping_line} onChange={(e) => setField("shipping_line", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Vessel Name</label>
                    <input className="input" placeholder="Grande Lagos" value={form.vessel_name} onChange={(e) => setField("vessel_name", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Voyage Number</label>
                    <input className="input mono" value={form.voyage_number} onChange={(e) => setField("voyage_number", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Bill of Lading No.</label>
                    <input className="input mono" value={form.bill_of_lading_number} onChange={(e) => setField("bill_of_lading_number", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Container No.</label>
                    <input className="input mono" value={form.container_number} onChange={(e) => setField("container_number", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Arrival Date</label>
                    <input type="date" className="input" value={form.arrival_date} onChange={(e) => setField("arrival_date", e.target.value)} />
                  </div>
                </div>
              </div>

              <div>
                <h4 style={{ margin: "0 0 8px", fontSize: 13, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  2. Nigeria Customs Service (NCS) References
                </h4>
                <div className="form-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
                  <div className="field">
                    <label>Form M Number</label>
                    <input className="input mono" placeholder="MF20260012345" value={form.form_m_number} onChange={(e) => setField("form_m_number", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>PAAR Number</label>
                    <input className="input mono" placeholder="PAAR-2026-778812" value={form.paar_number} onChange={(e) => setField("paar_number", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>SGD (C-Number)</label>
                    <input className="input mono" placeholder="C-2026-118844" value={form.sgd_number} onChange={(e) => setField("sgd_number", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Assessment Number</label>
                    <input className="input mono" value={form.assessment_number} onChange={(e) => setField("assessment_number", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Assessment Date</label>
                    <input type="date" className="input" value={form.assessment_date} onChange={(e) => setField("assessment_date", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>HS Code</label>
                    <input className="input mono" placeholder="8703.23.10" value={form.hs_code} onChange={(e) => setField("hs_code", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Duty Certificate No.</label>
                    <input className="input mono" placeholder="NCS-CDC-2026-004412" value={form.customs_duty_certificate_number} onChange={(e) => setField("customs_duty_certificate_number", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Release Order No.</label>
                    <input className="input mono" value={form.release_order_number} onChange={(e) => setField("release_order_number", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Clearance Date</label>
                    <input type="date" className="input" value={form.clearance_date} onChange={(e) => setField("clearance_date", e.target.value)} />
                  </div>
                </div>
              </div>

              <div>
                <h4 style={{ margin: "0 0 8px", fontSize: 13, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  3. Valuation, Duties &amp; Levies (NGN) — Total Duty Paid:{" "}
                  <span className="mono">{formatMoney(computedTotal || totalDuty)}</span>
                </h4>
                <div className="form-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
                  <div className="field">
                    <label>CIF Value (NGN)</label>
                    <input className="input mono" value={form.cif_value} onChange={(e) => setField("cif_value", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Exchange Rate</label>
                    <input className="input mono" value={form.exchange_rate} onChange={(e) => setField("exchange_rate", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Import Duty</label>
                    <input className="input mono" value={form.import_duty_amount} onChange={(e) => setField("import_duty_amount", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Surcharge (7%)</label>
                    <input className="input mono" value={form.surcharge_amount} onChange={(e) => setField("surcharge_amount", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>NAC Levy</label>
                    <input className="input mono" value={form.levy_amount} onChange={(e) => setField("levy_amount", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>CISS (1%)</label>
                    <input className="input mono" value={form.ciss_amount} onChange={(e) => setField("ciss_amount", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>ETLS (0.5%)</label>
                    <input className="input mono" value={form.etls_amount} onChange={(e) => setField("etls_amount", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>VAT (7.5%)</label>
                    <input className="input mono" value={form.vat_amount} onChange={(e) => setField("vat_amount", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Other Charges</label>
                    <input className="input mono" value={form.other_charges_amount} onChange={(e) => setField("other_charges_amount", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Duty Payment Ref.</label>
                    <input className="input mono" placeholder="REMITA-..." value={form.duty_payment_reference} onChange={(e) => setField("duty_payment_reference", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Duty Payment Date</label>
                    <input type="date" className="input" value={form.duty_payment_date} onChange={(e) => setField("duty_payment_date", e.target.value)} />
                  </div>
                </div>
              </div>

              <div>
                <h4 style={{ margin: "0 0 8px", fontSize: 13, textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  4. Clearing Agent &amp; Verification
                </h4>
                <div className="form-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
                  <div className="field">
                    <label>Clearing Agent Name</label>
                    <input className="input" value={form.clearing_agent_name} onChange={(e) => setField("clearing_agent_name", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Agent License No.</label>
                    <input className="input mono" value={form.clearing_agent_license} onChange={(e) => setField("clearing_agent_license", e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Verification Status</label>
                    <select
                      className="input"
                      value={form.verification_status}
                      onChange={(e) =>
                        setField(
                          "verification_status",
                          e.target.value as "pending" | "verified" | "flagged"
                        )
                      }
                    >
                      <option value="pending">Pending Verification</option>
                      <option value="verified">Verified (NCS)</option>
                      <option value="flagged">Flagged / Query Raised</option>
                    </select>
                  </div>
                  <div className="field" style={{ gridColumn: "1 / -1" }}>
                    <label>Customs Notes</label>
                    <input className="input" placeholder="e.g. Original NCS C-Number & duty certificate verified on NCS portal." value={form.notes} onChange={(e) => setField("notes", e.target.value)} />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={loading || saving}>
            {saving ? "Saving…" : "Save Customs Details"}
          </button>
        </div>
      </form>
    </div>
  );
}
