"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { DocumentModal } from "@/components/DocumentModal";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, formatMoney, statusTone } from "@/lib/api";
import type {
  BalanceSheet,
  Branch,
  Customer,
  Expense,
  ExpenseCategory,
  InvoiceRegisterRow,
  JournalEntry,
  PaginatedResponse,
  Payment,
  ProfitAndLoss,
  SalesOrder,
  TrialBalance,
} from "@/lib/types";

type FinanceTab = "statements" | "invoices" | "payments" | "expenses" | "journals";

export default function FinancePage() {
  const { activeTenantId } = useAuth();
  const [tab, setTab] = useState<FinanceTab>("statements");
  const [tb, setTb] = useState<TrialBalance | null>(null);
  const [pnl, setPnl] = useState<ProfitAndLoss | null>(null);
  const [bs, setBs] = useState<BalanceSheet | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRegisterRow[]>([]);
  const [invoiceOrderId, setInvoiceOrderId] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<InvoiceRegisterRow | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [journals, setJournals] = useState<JournalEntry[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [refundTarget, setRefundTarget] = useState<Payment | null>(null);
  const [receiptPaymentId, setReceiptPaymentId] = useState<string | null>(null);
  const [reverseTarget, setReverseTarget] = useState<JournalEntry | null>(null);

  const [paymentForm, setPaymentForm] = useState({
    branch: "",
    customer: "",
    sales_order: "",
    receipt_number: "",
    payment_method: "bank_transfer",
    payment_date: "",
    amount: "0.00",
    external_reference: "",
  });

  const [expenseForm, setExpenseForm] = useState({
    branch: "",
    category: "",
    reference_number: "",
    expense_date: "",
    vendor_name: "",
    description: "",
    payment_method: "bank_transfer",
    amount: "0.00",
  });

  const [refundForm, setRefundForm] = useState({
    refund_number: "",
    refund_date: "",
    amount: "0.00",
    reason: "",
  });

  const [reverseForm, setReverseForm] = useState({
    reversal_number: "",
    reversal_date: "",
    reason: "",
  });

  useEffect(() => {
    if (!activeTenantId) return;
    let cancelled = false;

    async function fetchFinance() {
      try {
        const [invR, tbD, pnlD, bsD, payR, expR, catR, jeR, brR, custR, ordR] = await Promise.all([
          apiRequest<{ results: InvoiceRegisterRow[] }>("/invoicing/invoices/register/").catch(
            () => ({ results: [] as InvoiceRegisterRow[] })
          ),
          apiRequest<TrialBalance>("/accounting/reports/trial-balance/"),
          apiRequest<ProfitAndLoss>("/accounting/reports/profit-and-loss/"),
          apiRequest<BalanceSheet>("/accounting/reports/balance-sheet/"),
          apiRequest<PaginatedResponse<Payment>>("/payments/payments/"),
          apiRequest<PaginatedResponse<Expense>>("/expenses/expenses/"),
          apiRequest<PaginatedResponse<ExpenseCategory>>("/expenses/categories/"),
          apiRequest<PaginatedResponse<JournalEntry>>("/accounting/journals/"),
          apiRequest<PaginatedResponse<Branch>>("/organization/branches/"),
          apiRequest<PaginatedResponse<Customer>>("/customers/customers/").catch(() => ({
            results: [] as Customer[],
          })),
          apiRequest<PaginatedResponse<SalesOrder>>("/sales/orders/").catch(() => ({
            results: [] as SalesOrder[],
          })),
        ]);
        if (cancelled) return;
        const today = new Date().toISOString().slice(0, 10);
        setInvoices(invR.results);
        setTb(tbD);
        setPnl(pnlD);
        setBs(bsD);
        setPayments(payR.results);
        setExpenses(expR.results);
        setCategories(catR.results);
        setJournals(jeR.results);
        setBranches(brR.results);
        setCustomers(custR.results);
        setOrders(ordR.results);

        setPaymentForm((p) => ({
          ...p,
          branch: p.branch || brR.results[0]?.id || "",
          customer: p.customer || custR.results[0]?.id || "",
          payment_date: p.payment_date || today,
        }));
        setExpenseForm((p) => ({
          ...p,
          branch: p.branch || brR.results[0]?.id || "",
          category: p.category || catR.results[0]?.id || "",
          expense_date: p.expense_date || today,
        }));
        setRefundForm((p) => ({ ...p, refund_date: p.refund_date || today }));
        setReverseForm((p) => ({ ...p, reversal_date: p.reversal_date || today }));
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Finance views require Owner, Accountant, Finance Officer, or Auditor role."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchFinance();
    return () => {
      cancelled = true;
    };
  }, [activeTenantId, reloadKey]);

  const reload = (msg?: string) => {
    if (msg) setNotice(msg);
    setReloadKey((k) => k + 1);
  };

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/payments/payments/", {
        method: "POST",
        body: JSON.stringify({
          ...paymentForm,
          sales_order: paymentForm.sales_order || null,
          idempotency_key: `web-pay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      setShowPaymentModal(false);
      setPaymentForm((p) => ({ ...p, receipt_number: "", amount: "0.00", external_reference: "" }));
      reload("Payment receipt recorded and posted to double-entry ledger.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record payment.");
    }
  }

  async function handleVoidInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!voidTarget) return;
    setError(null);
    try {
      await apiRequest(`/invoicing/invoices/${voidTarget.id}/void/`, {
        method: "POST",
        body: JSON.stringify({ reason: voidReason }),
      });
      setVoidTarget(null);
      setVoidReason("");
      reload("Invoice voided. The record is kept on file.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to void invoice.");
    }
  }

  async function handleReconcile(paymentId: string) {
    setError(null);
    try {
      await apiRequest(`/payments/payments/${paymentId}/reconcile/`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      reload("Payment marked reconciled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reconcile payment.");
    }
  }

  async function handleRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    setError(null);
    try {
      await apiRequest(`/payments/payments/${refundTarget.id}/refund/`, {
        method: "POST",
        body: JSON.stringify({
          ...refundForm,
          idempotency_key: `web-ref-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      setRefundTarget(null);
      setRefundForm((p) => ({ ...p, refund_number: "", amount: "0.00", reason: "" }));
      reload("Refund processed and posted to ledger.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refund failed.");
    }
  }

  async function handleCreateExpense(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/expenses/expenses/", {
        method: "POST",
        body: JSON.stringify(expenseForm),
      });
      setShowExpenseModal(false);
      setExpenseForm((p) => ({ ...p, reference_number: "", description: "", amount: "0.00" }));
      reload("Draft expense submitted for approval.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit expense.");
    }
  }

  async function handleApproveExpense(expenseId: string) {
    setError(null);
    try {
      await apiRequest(`/expenses/expenses/${expenseId}/approve/`, { method: "POST" });
      reload("Expense approved and posted to double-entry ledger.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to approve expense.");
    }
  }

  async function handleReverseJournal(e: React.FormEvent) {
    e.preventDefault();
    if (!reverseTarget) return;
    setError(null);
    try {
      await apiRequest(`/accounting/journals/${reverseTarget.id}/reverse/`, {
        method: "POST",
        body: JSON.stringify(reverseForm),
      });
      setReverseTarget(null);
      setReverseForm((p) => ({ ...p, reversal_number: "", reason: "" }));
      reload("Reversing journal entry posted cleanly.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reversal failed.");
    }
  }

  const currency = tb?.currency || "NGN";

  return (
    <AppShell
      title="Finance & Double-Entry Ledger"
      subtitle="Immutable general ledger, reconciled trial balance, payments, refunds, and expenses"
      actions={
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowExpenseModal(true)}
          >
            + Submit Expense
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowPaymentModal(true)}
          >
            + Record Payment
          </button>
        </div>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {loading ? (
        <div className="panel">
          <div className="empty-state">Loading financial statements...</div>
        </div>
      ) : (
        <>
          {pnl && bs && tb && (
            <section className="kpi-grid">
              <article className="kpi-card">
                <span className="kpi-label">Total Revenue (P&amp;L)</span>
                <span className="kpi-value mono">{formatMoney(pnl.total_revenue, currency)}</span>
                <span className="kpi-foot">Posted revenue accounts</span>
              </article>
              <article className="kpi-card">
                <span className="kpi-label">Total Expenses (P&amp;L)</span>
                <span className="kpi-value mono">{formatMoney(pnl.total_expenses, currency)}</span>
                <span className="kpi-foot">Net Profit: {formatMoney(pnl.net_profit, currency)}</span>
              </article>
              <article className="kpi-card">
                <span className="kpi-label">Total Assets</span>
                <span className="kpi-value mono">{formatMoney(bs.total_assets, currency)}</span>
                <span className="kpi-foot">
                  Balance Sheet:{" "}
                  <strong>{bs.is_balanced ? "Balanced" : "Check Discrepancy"}</strong>
                </span>
              </article>
              <article className="kpi-card">
                <span className="kpi-label">Trial Balance Check</span>
                <span className="kpi-value mono">{formatMoney(tb.total_debits, currency)}</span>
                <span className="kpi-foot">
                  <span className={`badge ${tb.is_balanced ? "badge-success" : "badge-danger"}`}>
                    {tb.is_balanced ? "Debits == Credits" : "Unbalanced"}
                  </span>
                </span>
              </article>
            </section>
          )}

          <div className="filter-pills">
            {(
              [
                ["statements", "Trial Balance & Statements"],
                ["invoices", `Invoices (${invoices.length})`],
                ["payments", `Payments (${payments.length})`],
                ["expenses", `Expenses (${expenses.length})`],
                ["journals", `Journal Entries (${journals.length})`],
              ] as [FinanceTab, string][]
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

          {tab === "statements" && tb && (
            <section className="panel">
              <div className="panel-header">
                <h2>Trial Balance</h2>
                <span className="mono topbar-sub">
                  DR {formatMoney(tb.total_debits, currency)} / CR{" "}
                  {formatMoney(tb.total_credits, currency)}
                </span>
              </div>
              {tb.accounts.length === 0 ? (
                <div className="empty-state">No posted journal lines yet.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Account</th>
                        <th>Type</th>
                        <th className="text-right">Total Debit</th>
                        <th className="text-right">Total Credit</th>
                        <th className="text-right">Net Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tb.accounts.map((row) => (
                        <tr key={row.account_id}>
                          <td className="mono">{row.code}</td>
                          <td><strong>{row.name}</strong></td>
                          <td style={{ textTransform: "capitalize" }}>{row.account_type}</td>
                          <td className="text-right mono">{formatMoney(row.debit, currency)}</td>
                          <td className="text-right mono">{formatMoney(row.credit, currency)}</td>
                          <td className="text-right mono"><strong>{formatMoney(row.balance, currency)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {tab === "invoices" && (
            <section className="panel">
              <div className="panel-header">
                <h2>Invoice Register</h2>
                <span className="topbar-sub">
                  Issued when a sales order is confirmed. Issued invoices cannot be edited; void
                  them to correct.
                </span>
              </div>
              {invoices.length === 0 ? (
                <div className="empty-state">No invoices issued yet.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Invoice #</th>
                        <th>Customer / Order</th>
                        <th>Issued / Due</th>
                        <th>Status</th>
                        <th className="text-right">Total</th>
                        <th className="text-right">Paid</th>
                        <th className="text-right">Balance</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map((inv) => (
                        <tr key={inv.id}>
                          <td className="mono" style={{ fontWeight: 600 }}>{inv.invoice_number}</td>
                          <td>
                            <div>{inv.customer}</div>
                            <div className="topbar-sub mono">{inv.order_number}</div>
                          </td>
                          <td>
                            <div className="mono" style={{ fontSize: 12 }}>{inv.issued_at.slice(0, 10)}</div>
                            <div className="topbar-sub mono">{inv.due_date ?? "—"}</div>
                          </td>
                          <td>
                            <span className={`badge ${statusTone(inv.status)}`}>{inv.status}</span>
                            {inv.status === "void" && inv.void_reason && (
                              <div className="topbar-sub">{inv.void_reason}</div>
                            )}
                          </td>
                          <td className="text-right mono"><strong>{formatMoney(inv.net_total, inv.currency)}</strong></td>
                          <td className="text-right mono">{formatMoney(inv.amount_paid, inv.currency)}</td>
                          <td className="text-right mono">{formatMoney(inv.balance_due, inv.currency)}</td>
                          <td className="text-right">
                            <div style={{ display: "inline-flex", gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setInvoiceOrderId(inv.sales_order_id)}
                              >
                                View
                              </button>
                              {inv.status === "issued" && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setVoidTarget(inv)}
                                >
                                  Void
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {tab === "payments" && (
            <section className="panel">
              <div className="panel-header">
                <h2>Customer Payments &amp; Refunds</h2>
                <span className="topbar-sub">{payments.length} receipts</span>
              </div>
              {payments.length === 0 ? (
                <div className="empty-state">No payments recorded yet.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Receipt #</th>
                        <th>Date / Method</th>
                        <th>Status</th>
                        <th className="text-right">Amount</th>
                        <th className="text-right">Refunded</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td className="mono" style={{ fontWeight: 600 }}>{p.receipt_number}</td>
                          <td>
                            <div className="mono" style={{ fontSize: 12 }}>{p.payment_date}</div>
                            <div className="topbar-sub" style={{ textTransform: "capitalize" }}>
                              {p.payment_method.replace("_", " ")}
                            </div>
                          </td>
                          <td>
                            <span className={`badge ${statusTone(p.status)}`}>
                              {p.status.replace("_", " ")}
                            </span>
                          </td>
                          <td className="text-right mono"><strong>{formatMoney(p.amount, p.currency)}</strong></td>
                          <td className="text-right mono">{formatMoney(p.refunded_amount, p.currency)}</td>
                          <td className="text-right">
                            <div style={{ display: "inline-flex", gap: 6 }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setReceiptPaymentId(p.id)}
                              >
                                Receipt
                              </button>
                              {p.status === "completed" && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => handleReconcile(p.id)}
                                >
                                  Reconcile
                                </button>
                              )}
                              {p.status !== "refunded" && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setRefundTarget(p)}
                                >
                                  Refund
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {tab === "expenses" && (
            <section className="panel">
              <div className="panel-header">
                <h2>Operating Expenses</h2>
                <span className="topbar-sub">{expenses.length} records</span>
              </div>
              {expenses.length === 0 ? (
                <div className="empty-state">No expenses submitted yet.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Ref #</th>
                        <th>Description / Vendor</th>
                        <th>Status</th>
                        <th className="text-right">Amount</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {expenses.map((ex) => (
                        <tr key={ex.id}>
                          <td className="mono">{ex.reference_number}</td>
                          <td>
                            <strong>{ex.description}</strong>
                            <div className="topbar-sub">{ex.vendor_name || "—"}</div>
                          </td>
                          <td>
                            <span className={`badge ${statusTone(ex.status)}`}>{ex.status}</span>
                          </td>
                          <td className="text-right mono">{formatMoney(ex.amount, ex.currency)}</td>
                          <td className="text-right">
                            {ex.status === "draft" ? (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handleApproveExpense(ex.id)}
                              >
                                Approve &amp; Post
                              </button>
                            ) : (
                              <span className="topbar-sub">Posted</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {tab === "journals" && (
            <section className="panel">
              <div className="panel-header">
                <h2>Immutable Double-Entry Journals</h2>
                <span className="topbar-sub">Corrections use reversing entries only</span>
              </div>
              {journals.length === 0 ? (
                <div className="empty-state">No journal entries posted yet.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Entry #</th>
                        <th>Date</th>
                        <th>Description</th>
                        <th>Source</th>
                        <th>Status</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {journals.map((je) => (
                        <tr key={je.id}>
                          <td className="mono" style={{ fontWeight: 600 }}>{je.entry_number}</td>
                          <td className="mono" style={{ fontSize: 12 }}>{je.entry_date}</td>
                          <td>
                            <strong>{je.description}</strong>
                            <div className="topbar-sub">{je.lines.length} balanced lines</div>
                          </td>
                          <td>{je.source_type || "Manual"}</td>
                          <td>
                            <span className={`badge ${statusTone(je.status)}`}>{je.status}</span>
                          </td>
                          <td className="text-right">
                            {je.status === "posted" ? (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => {
                                  setReverseForm((p) => ({
                                    ...p,
                                    reversal_number: `${je.entry_number}-REV`,
                                  }));
                                  setReverseTarget(je);
                                }}
                              >
                                Reverse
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
          )}
        </>
      )}

      {showPaymentModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleRecordPayment}>
            <div className="modal-header">
              <h3>Record Customer Payment</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowPaymentModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="finance-f1">Customer</label>
                  <select id="finance-f1" className="select" required value={paymentForm.customer} onChange={(e) => setPaymentForm({ ...paymentForm, customer: e.target.value })}>
                    {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="finance-f2">Receipt Number</label>
                  <input id="finance-f2" className="input mono" placeholder="Leave blank to auto-number (RCT-…)" value={paymentForm.receipt_number} onChange={(e) => setPaymentForm({ ...paymentForm, receipt_number: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="finance-f3">Payment Method</label>
                  <select id="finance-f3" className="select" value={paymentForm.payment_method} onChange={(e) => setPaymentForm({ ...paymentForm, payment_method: e.target.value })}>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="pos">POS Terminal</option>
                    <option value="cash">Cash</option>
                    <option value="paystack">Paystack</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="finance-f4">Amount (NGN)</label>
                  <input id="finance-f4" className="input mono" required value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="finance-f5">Allocate to Sales Order (Optional)</label>
                  <select id="finance-f5" className="select" value={paymentForm.sales_order} onChange={(e) => setPaymentForm({ ...paymentForm, sales_order: e.target.value })}>
                    <option value="">Unallocated Deposit</option>
                    {orders.filter((o) => o.status !== "cancelled").map((o) => (
                      <option key={o.id} value={o.id}>{o.order_number}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowPaymentModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Record &amp; Post</button>
            </div>
          </form>
        </div>
      )}

      {showExpenseModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleCreateExpense}>
            <div className="modal-header">
              <h3>Submit Operating Expense</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowExpenseModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="finance-f6">Category</label>
                  <select id="finance-f6" className="select" required value={expenseForm.category} onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}>
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="finance-f7">Reference #</label>
                  <input id="finance-f7" className="input mono" required placeholder="EXP-2026-002" value={expenseForm.reference_number} onChange={(e) => setExpenseForm({ ...expenseForm, reference_number: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="finance-f8">Amount (NGN)</label>
                  <input id="finance-f8" className="input mono" required value={expenseForm.amount} onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="finance-f9">Vendor</label>
                  <input id="finance-f9" className="input" value={expenseForm.vendor_name} onChange={(e) => setExpenseForm({ ...expenseForm, vendor_name: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="finance-f10">Description</label>
                  <input id="finance-f10" className="input" required value={expenseForm.description} onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowExpenseModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Submit Draft</button>
            </div>
          </form>
        </div>
      )}

      {refundTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleRefund}>
            <div className="modal-header">
              <h3>Refund Receipt · {refundTarget.receipt_number}</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRefundTarget(null)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label htmlFor="finance-f11">Refund #</label><input id="finance-f11" className="input mono" required placeholder="REF-2026-001" value={refundForm.refund_number} onChange={(e) => setRefundForm({ ...refundForm, refund_number: e.target.value })} /></div>
                <div className="field"><label htmlFor="finance-f12">Amount (NGN)</label><input id="finance-f12" className="input mono" required value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label htmlFor="finance-f13">Reason</label><input id="finance-f13" className="input" required value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setRefundTarget(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Process Refund</button>
            </div>
          </form>
        </div>
      )}

      {reverseTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleReverseJournal}>
            <div className="modal-header">
              <h3>Reverse Journal · {reverseTarget.entry_number}</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReverseTarget(null)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label htmlFor="finance-f14">Reversal Entry #</label><input id="finance-f14" className="input mono" required value={reverseForm.reversal_number} onChange={(e) => setReverseForm({ ...reverseForm, reversal_number: e.target.value })} /></div>
                <div className="field"><label htmlFor="finance-f15">Reversal Date</label><input id="finance-f15" type="date" className="input" required value={reverseForm.reversal_date} onChange={(e) => setReverseForm({ ...reverseForm, reversal_date: e.target.value })} /></div>
                <div className="field" style={{ gridColumn: "1 / -1" }}><label htmlFor="finance-f16">Reason</label><input id="finance-f16" className="input" required value={reverseForm.reason} onChange={(e) => setReverseForm({ ...reverseForm, reason: e.target.value })} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setReverseTarget(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Post Reversing Entry</button>
            </div>
          </form>
        </div>
      )}

      {voidTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleVoidInvoice}>
            <div className="modal-header">
              <h3>Void Invoice · {voidTarget.invoice_number}</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setVoidTarget(null)}>Close</button>
            </div>
            <div className="modal-body">
              <p className="topbar-sub">
                The invoice stays on record marked void, with your reason and name. This cannot be
                undone.
              </p>
              <div className="field">
                <label htmlFor="finance-f17">Reason</label>
                <input id="finance-f17" className="input" required value={voidReason} onChange={(e) => setVoidReason(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setVoidTarget(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Void Invoice</button>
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

      {receiptPaymentId && (
        <DocumentModal
          kind="receipt"
          objectId={receiptPaymentId}
          onClose={() => setReceiptPaymentId(null)}
        />
      )}
    </AppShell>
  );
}
