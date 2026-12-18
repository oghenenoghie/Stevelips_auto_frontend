"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DocumentModal } from "@/components/DocumentModal";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, formatMoney, statusTone } from "@/lib/api";
import type {
  Branch,
  Customer,
  Lead,
  PaginatedResponse,
  Quotation,
  Reservation,
  SalesOrder,
  Vehicle,
} from "@/lib/types";

type SalesTab = "orders" | "reservations" | "quotations" | "customers" | "leads";

export default function SalesPage() {
  const { activeTenantId } = useAuth();
  const [tab, setTab] = useState<SalesTab>("orders");
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Modals
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [showReserveModal, setShowReserveModal] = useState(false);
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [handoverOrder, setHandoverOrder] = useState<SalesOrder | null>(null);
  const [invoiceOrderId, setInvoiceOrderId] = useState<string | null>(null);
  const [tradeInOrder, setTradeInOrder] = useState<SalesOrder | null>(null);

  const [customerForm, setCustomerForm] = useState({
    branch: "",
    reference_code: "",
    full_name: "",
    email: "",
    phone: "",
    city: "",
  });

  const [quoteForm, setQuoteForm] = useState({
    customer: "",
    vehicle: "",
    quote_number: "",
    unit_price: "0.00",
    discount_amount: "0.00",
    fees_amount: "0.00",
    valid_until: "",
  });

  const [reserveForm, setReserveForm] = useState({
    customer: "",
    vehicle: "",
    reference_number: "",
    deposit_required: "500000.00",
    deposit_paid: "500000.00",
    expires_at: "",
  });

  const [orderForm, setOrderForm] = useState({
    customer: "",
    customer_name: "",
    customer_phone: "",
    customer_email: "",
    customer_city: "",
    vehicle: "",
    reservation: "",
    order_number: "",
    vehicle_price: "0.00",
    discount_amount: "0.00",
    fees_amount: "0.00",
  });

  const [tradeInForm, setTradeInForm] = useState({
    make: "",
    model: "",
    year: "2018",
    vin: "",
    mileage: "65000",
    offered_allowance: "0.00",
  });

  const [handoverForm, setHandoverForm] = useState({
    odometer_at_handover: "0",
    keys_handed_over: "2",
    acknowledged_by_name: "",
    customer_acknowledged: true,
    notes: "",
  });

  useEffect(() => {
    if (!activeTenantId) return;
    let cancelled = false;

    async function fetchSales() {
      try {
        const [ordR, resR, qtR, custR, leadR, vehR, brR] = await Promise.all([
          apiRequest<PaginatedResponse<SalesOrder>>("/sales/orders/"),
          apiRequest<PaginatedResponse<Reservation>>("/sales/reservations/"),
          apiRequest<PaginatedResponse<Quotation>>("/sales/quotations/"),
          apiRequest<PaginatedResponse<Customer>>("/customers/customers/"),
          apiRequest<PaginatedResponse<Lead>>("/customers/leads/"),
          apiRequest<PaginatedResponse<Vehicle>>("/inventory/vehicles/"),
          apiRequest<PaginatedResponse<Branch>>("/organization/branches/"),
        ]);
        if (cancelled) return;
        const now = Date.now();
        const defaultValidUntil = new Date(now + 7 * 86400000).toISOString().slice(0, 10);
        const defaultExpiresAt = new Date(now + 3 * 86400000).toISOString().slice(0, 16);

        setOrders(ordR.results);
        setReservations(resR.results);
        setQuotations(qtR.results);
        setCustomers(custR.results);
        setLeads(leadR.results);
        setVehicles(vehR.results);
        setBranches(brR.results);

        const defaultCust = custR.results[0]?.id || "";
        const availVeh =
          vehR.results.find((v) => v.status === "available") || vehR.results[0];
        const defaultVehId = availVeh?.id || "";
        const defaultPrice = availVeh?.asking_price || "0.00";

        setCustomerForm((p) => (p.branch ? p : { ...p, branch: brR.results[0]?.id || "" }));
        setQuoteForm((p) => ({
          ...p,
          customer: p.customer || defaultCust,
          vehicle: p.vehicle || defaultVehId,
          unit_price: p.unit_price === "0.00" ? defaultPrice : p.unit_price,
          valid_until: p.valid_until || defaultValidUntil,
        }));
        setReserveForm((p) => ({
          ...p,
          customer: p.customer || defaultCust,
          vehicle: p.vehicle || defaultVehId,
          expires_at: p.expires_at || defaultExpiresAt,
        }));
        setOrderForm((p) => ({
          ...p,
          customer: p.customer || defaultCust,
          vehicle: p.vehicle || defaultVehId,
          vehicle_price: p.vehicle_price === "0.00" ? defaultPrice : p.vehicle_price,
        }));
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load CRM & sales data.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchSales();
    return () => {
      cancelled = true;
    };
  }, [activeTenantId, reloadKey]);

  const reload = (msg?: string) => {
    if (msg) setNotice(msg);
    setReloadKey((k) => k + 1);
  };

  async function handleCreateCustomer(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/customers/customers/", {
        method: "POST",
        body: JSON.stringify(customerForm),
      });
      setShowCustomerModal(false);
      setCustomerForm((p) => ({ ...p, reference_code: "", full_name: "", email: "", phone: "", city: "" }));
      reload("Customer profile created.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create customer.");
    }
  }

  async function handleCreateQuotation(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/sales/quotations/", {
        method: "POST",
        body: JSON.stringify(quoteForm),
      });
      setShowQuoteModal(false);
      setQuoteForm((p) => ({ ...p, quote_number: "" }));
      reload("Quotation issued.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create quotation.");
    }
  }

  async function handleApproveDiscount(quoteId: string) {
    setError(null);
    try {
      await apiRequest(`/sales/quotations/${quoteId}/approve-discount/`, { method: "POST" });
      reload("Quotation discount approved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to approve discount.");
    }
  }

  async function handleCreateReservation(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/sales/reservations/", {
        method: "POST",
        body: JSON.stringify({
          ...reserveForm,
          expires_at: new Date(reserveForm.expires_at).toISOString(),
        }),
      });
      setShowReserveModal(false);
      setReserveForm((p) => ({ ...p, reference_number: "" }));
      reload("Vehicle reserved and locked against double-selling.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reservation rejected.");
    }
  }

  async function handleCancelReservation(resId: string) {
    setError(null);
    try {
      await apiRequest(`/sales/reservations/${resId}/cancel/`, {
        method: "POST",
        body: JSON.stringify({ reason: "Cancelled via showroom portal" }),
      });
      reload("Reservation cancelled and vehicle released to Available stock.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel reservation.");
    }
  }

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/sales/orders/", {
        method: "POST",
        body: JSON.stringify({
          ...orderForm,
          customer: orderForm.customer || null,
          customer_details: orderForm.customer ? undefined : {
            full_name: orderForm.customer_name,
            phone: orderForm.customer_phone,
            email: orderForm.customer_email,
            city: orderForm.customer_city,
          },
          reservation: orderForm.reservation || null,
        }),
      });
      setShowOrderModal(false);
      setOrderForm((p) => ({ ...p, order_number: "", reservation: "" }));
      reload("Draft sales order created.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create sales order.");
    }
  }

  async function handleConfirmOrder(orderId: string) {
    setError(null);
    try {
      await apiRequest(`/sales/orders/${orderId}/confirm/`, { method: "POST" });
      reload("Sales order confirmed — vehicle marked SOLD.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to confirm order.");
    }
  }

  async function handleAddTradeIn(e: React.FormEvent) {
    e.preventDefault();
    if (!tradeInOrder) return;
    setError(null);
    try {
      await apiRequest(`/sales/orders/${tradeInOrder.id}/trade-in/`, {
        method: "POST",
        body: JSON.stringify({
          ...tradeInForm,
          year: Number.parseInt(tradeInForm.year, 10),
          mileage: Number.parseInt(tradeInForm.mileage, 10) || 0,
        }),
      });
      setTradeInOrder(null);
      reload("Trade-in attached (pending manager approval).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to attach trade-in.");
    }
  }

  async function handleApproveTradeIn(tradeInId: string) {
    setError(null);
    try {
      await apiRequest(`/sales/trade-ins/${tradeInId}/approve/`, { method: "POST" });
      reload("Trade-in approved and sales order net total updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to approve trade-in.");
    }
  }

  async function handleCompleteHandover(e: React.FormEvent) {
    e.preventDefault();
    if (!handoverOrder) return;
    setError(null);
    try {
      await apiRequest(`/sales/orders/${handoverOrder.id}/handover/`, {
        method: "POST",
        body: JSON.stringify({
          odometer_at_handover: Number.parseInt(handoverForm.odometer_at_handover, 10) || 0,
          keys_handed_over: Number.parseInt(handoverForm.keys_handed_over, 10) || 1,
          customer_acknowledged: handoverForm.customer_acknowledged,
          acknowledged_by_name: handoverForm.acknowledged_by_name,
          checklist: { keys: true, documents: true, inspection_copy: true },
          notes: handoverForm.notes,
        }),
      });
      setHandoverOrder(null);
      reload("Vehicle handover completed with customer acknowledgement.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Handover failed.");
    }
  }

  const customerMap = new Map(customers.map((c) => [c.id, c.full_name]));
  const vehicleMap = new Map(
    vehicles.map((v) => [v.id, `${v.stock_number} · ${v.year} ${v.make} ${v.model}`])
  );

  return (
    <AppShell
      title="CRM & Showroom Sales"
      subtitle="Quotations, deposit reservations, trade-ins, sales orders, and vehicle handover"
      actions={
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCustomerModal(true)}>
            + Customer
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowQuoteModal(true)}>
            + Quotation
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowReserveModal(true)}>
            + Reserve
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowOrderModal(true)}>
            + Sales Order
          </button>
        </div>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="filter-pills">
        {(
          [
            ["orders", `Sales Orders (${orders.length})`],
            ["reservations", `Reservations (${reservations.length})`],
            ["quotations", `Quotations (${quotations.length})`],
            ["customers", `Customers (${customers.length})`],
            ["leads", `Leads (${leads.length})`],
          ] as [SalesTab, string][]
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
          <div className="empty-state">Loading CRM &amp; sales records...</div>
        ) : tab === "orders" ? (
          orders.length === 0 ? (
            <div className="empty-state">No sales orders recorded yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order #</th>
                    <th>Customer / Vehicle</th>
                    <th>Status</th>
                    <th className="text-right">Net Total</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="mono" style={{ fontWeight: 600 }}>
                        {o.order_number}
                      </td>
                      <td>
                        <strong>{customerMap.get(o.customer) || o.customer}</strong>
                        <div className="topbar-sub">{vehicleMap.get(o.vehicle) || o.vehicle}</div>
                      </td>
                      <td>
                        <span className={`badge ${statusTone(o.status)}`}>{o.status}</span>
                        {o.trade_in && (
                          <div className="topbar-sub">
                            Trade-in: {o.trade_in.year} {o.trade_in.make} ({o.trade_in.status})
                          </div>
                        )}
                      </td>
                      <td className="text-right mono">
                        <strong>{formatMoney(o.net_total, o.currency)}</strong>
                      </td>
                      <td className="text-right">
                        <div style={{ display: "inline-flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                          {o.status === "draft" && !o.trade_in && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setTradeInOrder(o)}
                            >
                              + Trade-In
                            </button>
                          )}
                          {o.status === "draft" && o.trade_in?.status === "pending" && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleApproveTradeIn(o.trade_in!.id)}
                            >
                              Approve Trade-In
                            </button>
                          )}
                          {o.status === "draft" && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleConfirmOrder(o.id)}
                            >
                              Confirm Sale
                            </button>
                          )}
                          {o.status === "confirmed" && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                setHandoverForm((p) => ({
                                  ...p,
                                  acknowledged_by_name: customerMap.get(o.customer) || "",
                                }));
                                setHandoverOrder(o);
                              }}
                            >
                              Handover
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setInvoiceOrderId(o.id)}
                          >
                            Invoice
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === "reservations" ? (
          reservations.length === 0 ? (
            <div className="empty-state">No reservations created yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ref #</th>
                    <th>Customer / Vehicle</th>
                    <th>Status</th>
                    <th className="text-right">Deposit Paid</th>
                    <th>Expires</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {reservations.map((r) => (
                    <tr key={r.id}>
                      <td className="mono">{r.reference_number}</td>
                      <td>
                        <strong>{customerMap.get(r.customer) || r.customer}</strong>
                        <div className="topbar-sub">{vehicleMap.get(r.vehicle) || r.vehicle}</div>
                      </td>
                      <td>
                        <span className={`badge ${statusTone(r.status)}`}>{r.status}</span>
                      </td>
                      <td className="text-right mono">{formatMoney(r.deposit_paid, r.currency)}</td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {new Date(r.expires_at).toLocaleDateString()}
                      </td>
                      <td className="text-right">
                        {r.status === "active" ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleCancelReservation(r.id)}
                          >
                            Cancel &amp; Release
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
          )
        ) : tab === "quotations" ? (
          quotations.length === 0 ? (
            <div className="empty-state">No quotations created yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Quote #</th>
                    <th>Customer / Vehicle</th>
                    <th>Status</th>
                    <th className="text-right">Discount</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {quotations.map((q) => (
                    <tr key={q.id}>
                      <td className="mono">{q.quote_number}</td>
                      <td>
                        <strong>{customerMap.get(q.customer) || q.customer}</strong>
                        <div className="topbar-sub">{vehicleMap.get(q.vehicle) || q.vehicle}</div>
                      </td>
                      <td>
                        <span className={`badge ${statusTone(q.status)}`}>
                          {q.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="text-right mono">{formatMoney(q.discount_amount, q.currency)}</td>
                      <td className="text-right mono">
                        <strong>{formatMoney(q.total_amount, q.currency)}</strong>
                      </td>
                      <td className="text-right">
                        {q.status === "pending_approval" ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleApproveDiscount(q.id)}
                          >
                            Approve Discount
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
          )
        ) : tab === "customers" ? (
          customers.length === 0 ? (
            <div className="empty-state">No customers added yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Ref Code</th>
                    <th>Name</th>
                    <th>Type</th>
                    <th>Phone / Email</th>
                    <th>Location</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={c.id}>
                      <td className="mono">{c.reference_code}</td>
                      <td>
                        <strong>{c.full_name}</strong>
                      </td>
                      <td style={{ textTransform: "capitalize" }}>{c.customer_type}</td>
                      <td>
                        <div>{c.phone}</div>
                        <div className="topbar-sub">{c.email || "—"}</div>
                      </td>
                      <td>{[c.city, c.state].filter(Boolean).join(", ") || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : leads.length === 0 ? (
          <div className="empty-state">No leads recorded yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Source</th>
                  <th>Status</th>
                  <th className="text-right">Budget Range</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <strong>{customerMap.get(lead.customer) || lead.customer}</strong>
                    </td>
                    <td style={{ textTransform: "capitalize" }}>{lead.source.replace("_", " ")}</td>
                    <td>
                      <span className={`badge ${statusTone(lead.status)}`}>{lead.status}</span>
                    </td>
                    <td className="text-right mono">
                      {formatMoney(lead.budget_min)} – {formatMoney(lead.budget_max)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showCustomerModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleCreateCustomer}>
            <div className="modal-header">
              <h3>New Customer Profile</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowCustomerModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="sales-f1">Reference Code</label>
                  <input id="sales-f1" className="input mono" required placeholder="CUST-2026-002" value={customerForm.reference_code} onChange={(e) => setCustomerForm({ ...customerForm, reference_code: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f2">Full Name</label>
                  <input id="sales-f2" className="input" required value={customerForm.full_name} onChange={(e) => setCustomerForm({ ...customerForm, full_name: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f3">Phone</label>
                  <input id="sales-f3" className="input" required value={customerForm.phone} onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f4">Email</label>
                  <input id="sales-f4" type="email" className="input" value={customerForm.email} onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f5">City</label>
                  <input id="sales-f5" className="input" value={customerForm.city} onChange={(e) => setCustomerForm({ ...customerForm, city: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowCustomerModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Customer</button>
            </div>
          </form>
        </div>
      )}

      {showQuoteModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleCreateQuotation}>
            <div className="modal-header">
              <h3>Issue Quotation</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowQuoteModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="sales-f6">Customer</label>
                  <select id="sales-f6" className="select" required value={quoteForm.customer} onChange={(e) => setQuoteForm({ ...quoteForm, customer: e.target.value })}>
                    {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="sales-f7">Vehicle</label>
                  <select id="sales-f7" className="select" required value={quoteForm.vehicle} onChange={(e) => setQuoteForm({ ...quoteForm, vehicle: e.target.value })}>
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.stock_number} — {v.year} {v.make} {v.model}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="sales-f8">Quote Number</label>
                  <input id="sales-f8" className="input mono" required placeholder="QT-2026-002" value={quoteForm.quote_number} onChange={(e) => setQuoteForm({ ...quoteForm, quote_number: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f9">Valid Until</label>
                  <input id="sales-f9" type="date" className="input" required value={quoteForm.valid_until} onChange={(e) => setQuoteForm({ ...quoteForm, valid_until: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f10">Unit Price (NGN)</label>
                  <input id="sales-f10" className="input mono" required value={quoteForm.unit_price} onChange={(e) => setQuoteForm({ ...quoteForm, unit_price: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f11">Discount (NGN · &gt;0 requires approval)</label>
                  <input id="sales-f11" className="input mono" value={quoteForm.discount_amount} onChange={(e) => setQuoteForm({ ...quoteForm, discount_amount: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowQuoteModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Create Quotation</button>
            </div>
          </form>
        </div>
      )}

      {showReserveModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleCreateReservation}>
            <div className="modal-header">
              <h3>Reserve Vehicle</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowReserveModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="sales-f12">Customer</label>
                  <select id="sales-f12" className="select" required value={reserveForm.customer} onChange={(e) => setReserveForm({ ...reserveForm, customer: e.target.value })}>
                    {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="sales-f13">Available Vehicle</label>
                  <select id="sales-f13" className="select" required value={reserveForm.vehicle} onChange={(e) => setReserveForm({ ...reserveForm, vehicle: e.target.value })}>
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.stock_number} ({v.status}) — {v.year} {v.make} {v.model}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="sales-f14">Reference #</label>
                  <input id="sales-f14" className="input mono" required placeholder="RES-2026-002" value={reserveForm.reference_number} onChange={(e) => setReserveForm({ ...reserveForm, reference_number: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f15">Expires At</label>
                  <input id="sales-f15" type="datetime-local" className="input" required value={reserveForm.expires_at} onChange={(e) => setReserveForm({ ...reserveForm, expires_at: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f16">Deposit Required (NGN)</label>
                  <input id="sales-f16" className="input mono" required value={reserveForm.deposit_required} onChange={(e) => setReserveForm({ ...reserveForm, deposit_required: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f17">Deposit Paid (NGN)</label>
                  <input id="sales-f17" className="input mono" required value={reserveForm.deposit_paid} onChange={(e) => setReserveForm({ ...reserveForm, deposit_paid: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowReserveModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Lock &amp; Reserve</button>
            </div>
          </form>
        </div>
      )}

      {showOrderModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal sales-order-modal" onSubmit={handleCreateOrder}>
            <div className="modal-header">
              <h3>New Sales Order</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowOrderModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <p className="topbar-sub">Choose an existing customer or enter their details here. New customer details are automatically saved to the Customers register when the invoice/order is created.</p>
              <div className="form-grid sales-order-grid">
                <div className="field">
                  <label htmlFor="sales-f18">Existing Customer (Optional)</label>
                  <select id="sales-f18" className="select" value={orderForm.customer} onChange={(e) => setOrderForm({ ...orderForm, customer: e.target.value })}>
                    <option value="">Create customer from details below</option>
                    {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name} · {c.phone}</option>)}
                  </select>
                </div>
                {!orderForm.customer && <>
                  <div className="field"><label htmlFor="sales-f19">Customer Full Name</label><input id="sales-f19" className="input" required value={orderForm.customer_name} onChange={(e) => setOrderForm({ ...orderForm, customer_name: e.target.value })} /></div>
                  <div className="field"><label htmlFor="sales-f20">Phone Number</label><input id="sales-f20" className="input" required type="tel" inputMode="tel" value={orderForm.customer_phone} onChange={(e) => setOrderForm({ ...orderForm, customer_phone: e.target.value })} /></div>
                  <div className="field"><label htmlFor="sales-f21">Email (Optional)</label><input id="sales-f21" className="input" type="email" value={orderForm.customer_email} onChange={(e) => setOrderForm({ ...orderForm, customer_email: e.target.value })} /></div>
                  <div className="field"><label htmlFor="sales-f22">City (Optional)</label><input id="sales-f22" className="input" value={orderForm.customer_city} onChange={(e) => setOrderForm({ ...orderForm, customer_city: e.target.value })} /></div>
                </>}
                <div className="field">
                  <label htmlFor="sales-f23">Vehicle</label>
                  <select id="sales-f23" className="select" required value={orderForm.vehicle} onChange={(e) => setOrderForm({ ...orderForm, vehicle: e.target.value })}>
                    {vehicles.map((v) => <option key={v.id} value={v.id}>{v.stock_number} ({v.status}) — {v.year} {v.make} {v.model}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="sales-f24">Order Number</label>
                  <input id="sales-f24" className="input mono" placeholder="Leave blank to auto-number (SO-…)" value={orderForm.order_number} onChange={(e) => setOrderForm({ ...orderForm, order_number: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f25">Active Reservation (Optional)</label>
                  <select id="sales-f25" className="select" value={orderForm.reservation} onChange={(e) => setOrderForm({ ...orderForm, reservation: e.target.value })}>
                    <option value="">None (Direct Sale)</option>
                    {reservations.filter((r) => r.status === "active").map((r) => (
                      <option key={r.id} value={r.id}>{r.reference_number}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="sales-f26">Vehicle Price (NGN)</label>
                  <input id="sales-f26" className="input mono" required value={orderForm.vehicle_price} onChange={(e) => setOrderForm({ ...orderForm, vehicle_price: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="sales-f27">Discount (NGN)</label>
                  <input id="sales-f27" className="input mono" value={orderForm.discount_amount} onChange={(e) => setOrderForm({ ...orderForm, discount_amount: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowOrderModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Create Sales Order</button>
            </div>
          </form>
        </div>
      )}

      {tradeInOrder && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleAddTradeIn}>
            <div className="modal-header">
              <h3>Attach Trade-In · {tradeInOrder.order_number}</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTradeInOrder(null)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label htmlFor="sales-f28">Make</label><input id="sales-f28" className="input" required value={tradeInForm.make} onChange={(e) => setTradeInForm({ ...tradeInForm, make: e.target.value })} /></div>
                <div className="field"><label htmlFor="sales-f29">Model</label><input id="sales-f29" className="input" required value={tradeInForm.model} onChange={(e) => setTradeInForm({ ...tradeInForm, model: e.target.value })} /></div>
                <div className="field"><label htmlFor="sales-f30">Year</label><input id="sales-f30" type="number" className="input" required value={tradeInForm.year} onChange={(e) => setTradeInForm({ ...tradeInForm, year: e.target.value })} /></div>
                <div className="field"><label htmlFor="sales-f31">VIN</label><input id="sales-f31" className="input mono" required value={tradeInForm.vin} onChange={(e) => setTradeInForm({ ...tradeInForm, vin: e.target.value })} /></div>
                <div className="field"><label htmlFor="sales-f32">Mileage</label><input id="sales-f32" type="number" className="input" value={tradeInForm.mileage} onChange={(e) => setTradeInForm({ ...tradeInForm, mileage: e.target.value })} /></div>
                <div className="field"><label htmlFor="sales-f33">Offered Allowance (NGN)</label><input id="sales-f33" className="input mono" required value={tradeInForm.offered_allowance} onChange={(e) => setTradeInForm({ ...tradeInForm, offered_allowance: e.target.value })} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setTradeInOrder(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Attach Trade-In</button>
            </div>
          </form>
        </div>
      )}

      {handoverOrder && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleCompleteHandover}>
            <div className="modal-header">
              <h3>Complete Handover · {handoverOrder.order_number}</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setHandoverOrder(null)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label htmlFor="sales-f34">Odometer at Handover</label><input id="sales-f34" type="number" className="input" value={handoverForm.odometer_at_handover} onChange={(e) => setHandoverForm({ ...handoverForm, odometer_at_handover: e.target.value })} /></div>
                <div className="field"><label htmlFor="sales-f35">Keys Handed Over</label><input id="sales-f35" type="number" className="input" value={handoverForm.keys_handed_over} onChange={(e) => setHandoverForm({ ...handoverForm, keys_handed_over: e.target.value })} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label htmlFor="sales-f36">Acknowledged By (Customer Name)</label><input id="sales-f36" className="input" required value={handoverForm.acknowledged_by_name} onChange={(e) => setHandoverForm({ ...handoverForm, acknowledged_by_name: e.target.value })} /></div>
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={handoverForm.customer_acknowledged} onChange={(e) => setHandoverForm({ ...handoverForm, customer_acknowledged: e.target.checked })} />
                Customer has inspected the vehicle, keys, and customs documents and signed acknowledgement.
              </label>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setHandoverOrder(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Complete Handover</button>
            </div>
          </form>
        </div>
      )}

      {invoiceOrderId && (
        <DocumentModal
          kind="invoice"
          objectId={invoiceOrderId}
          onClose={() => setInvoiceOrderId(null)}
        />
      )}
    </AppShell>
  );
}
