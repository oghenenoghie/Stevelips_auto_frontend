"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import type {
  AuditEvent,
  PaginatedResponse,
  TenantMembership,
} from "@/lib/types";

export default function AdminPage() {
  const { activeTenantId, activeMembership } = useAuth();
  const [memberships, setMemberships] = useState<TenantMembership[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [showStaffModal, setShowStaffModal] = useState(false);
  const [editingMembership, setEditingMembership] = useState<TenantMembership | null>(null);
  const [membershipForm, setMembershipForm] = useState({
    role: "sales_rep",
    all_branches: true,
    branch_ids: [] as string[],
    is_active: true,
  });
  const [savingMembership, setSavingMembership] = useState(false);

  const [staffForm, setStaffForm] = useState({
    email: "",
    first_name: "",
    last_name: "",
    role: "sales_rep",
    all_branches: true,
  });

  useEffect(() => {
    if (!activeTenantId) return;
    let cancelled = false;

    async function fetchAdmin() {
      try {
        const [memberR, auditR] = await Promise.all([
          apiRequest<PaginatedResponse<TenantMembership>>("/accounts/memberships/").catch(() => null),
          apiRequest<PaginatedResponse<AuditEvent>>("/audit/events/").catch(() => null),
        ]);
        if (cancelled) return;
        setMemberships(memberR?.results || []);
        setAuditEvents(auditR?.results || []);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load administration views.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchAdmin();
    return () => {
      cancelled = true;
    };
  }, [activeTenantId, reloadKey]);

  function openMembershipEditor(membership: TenantMembership) {
    setEditingMembership(membership);
    setMembershipForm({
      role: membership.role,
      all_branches: true,
      branch_ids: [],
      is_active: membership.is_active,
    });
  }

  async function handleUpdateMembership(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMembership) return;
    setSavingMembership(true);
    setError(null);
    try {
      await apiRequest(`/accounts/memberships/${editingMembership.id}/`, {
        method: "PATCH",
        body: JSON.stringify(membershipForm),
      });
      setEditingMembership(null);
      setNotice("Staff access updated.");
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update staff access.");
    } finally {
      setSavingMembership(false);
    }
  }

  async function handleAddStaff(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/accounts/memberships/", {
        method: "POST",
        body: JSON.stringify(staffForm),
      });
      setShowStaffModal(false);
      setStaffForm({
        email: "",
        first_name: "",
        last_name: "",
        role: "sales_rep",
        all_branches: true,
      });
      setNotice("Staff membership added.");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add staff member.");
    }
  }


  return (
    <AppShell
      title="Organisation, Staff & Audit"
      subtitle="Manage staff access and the immutable audit trail"
      actions={
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {activeMembership?.role === "owner" && (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowStaffModal(true)}>
                + Add Staff
              </button>
            </>
          )}
        </div>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {loading ? (
        <div className="panel">
          <div className="empty-state">Loading organisation &amp; audit records...</div>
        </div>
      ) : (
        <>
          <section className="panel-grid">
            

            <article className="panel">
              <div className="panel-header">
                <h2>Staff Memberships (RBAC)</h2>
                <span className="topbar-sub">{memberships.length} members</span>
              </div>
              {memberships.length === 0 ? (
                <div className="empty-state">Requires Owner, Branch Manager, or Auditor role.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Staff Email</th>
                        <th>Role</th>
                        {activeMembership?.role === "owner" && <th>Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {memberships.map((m) => (
                        <tr key={m.id}>
                          <td><strong>{m.user_email}</strong></td>
                          <td>
                            <span className="badge badge-info">{m.role.replace("_", " ")}</span>
                          </td>
                          <td className="topbar-sub">All dealership records</td>
                          {activeMembership?.role === "owner" && (
                            <td>
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => openMembershipEditor(m)}>
                                Manage
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2>Immutable Audit Trail</h2>
              <span className="topbar-sub">Append-only security &amp; financial events</span>
            </div>
            {auditEvents.length === 0 ? (
              <div className="empty-state">
                No audit events available (requires Owner, Accountant, or Auditor role).
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Timestamp (UTC)</th>
                      <th>Action</th>
                      <th>Resource</th>
                      <th>Actor</th>
                      <th>Correlation ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditEvents.map((ev) => (
                      <tr key={ev.id}>
                        <td className="mono" style={{ fontSize: 12 }}>
                          {new Date(ev.created_at).toISOString().replace("T", " ").slice(0, 19)}
                        </td>
                        <td><span className="badge badge-info">{ev.action}</span></td>
                        <td>
                          <strong>{ev.resource_type}</strong>
                          <div className="topbar-sub mono">{ev.resource_id.slice(0, 18)}</div>
                        </td>
                        <td>{ev.actor_email || "system"}</td>
                        <td className="mono" style={{ fontSize: 11 }}>
                          {ev.correlation_id ? ev.correlation_id.slice(0, 14) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {editingMembership && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Manage staff access">
          <form className="modal" onSubmit={handleUpdateMembership}>
            <div className="modal-header">
              <h3>Manage Staff Access</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingMembership(null)}>Close</button>
            </div>
            <div className="modal-body">
              <p className="topbar-sub">{editingMembership.user_email}</p>
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="membership-role">Dealership Role</label>
                  <select id="membership-role" className="select" value={membershipForm.role} onChange={(e) => setMembershipForm((current) => ({ ...current, role: e.target.value }))}>
                    <option value="owner">Dealership Owner</option>
                    
                    <option value="inventory_officer">Inventory / Procurement Officer</option>
                    <option value="inspector">Inspector / Valuation Officer</option>
                    <option value="sales_rep">Sales Representative</option>
                    <option value="finance_officer">Cashier / Finance Officer</option>
                    <option value="accountant">Accountant</option>
                    <option value="auditor">Read-only Auditor</option>
                  </select>
                </div>
                <div className="field">
                  <label><input type="checkbox" checked={membershipForm.is_active} onChange={(e) => setMembershipForm((current) => ({ ...current, is_active: e.target.checked }))} /> Active membership</label>
                  <span className="topbar-sub">Staff access applies across all dealership records.</span>
                </div>
              </div>
onChange={(e) => setMembershipForm((current) => ({
                            ...current,
                            branch_ids: e.target.checked
                              ? [...current.branch_ids, branch.id]
                              : current.branch_ids.filter((id) => id !== branch.id),
                          }))}
                        /> {branch.name} ({branch.code})
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setEditingMembership(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={savingMembership}>{savingMembership ? "Saving..." : "Save Staff Access"}</button>
            </div>
          </form>
        </div>
      )}

      {showStaffModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleAddStaff}>
            <div className="modal-header">
              <h3>Add Dealership Staff Member</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowStaffModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label>Work Email</label><input type="email" className="input" required value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} /></div>
                <div className="field">
                  <label>Role</label>
                  <select className="select" value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}>
                    <option value="owner">Dealership Owner</option>
                    <option value="branch_manager">Branch Manager</option>
                    <option value="inventory_officer">Inventory / Procurement Officer</option>
                    <option value="inspector">Inspector / Valuation Officer</option>
                    <option value="sales_rep">Sales Representative</option>
                    <option value="finance_officer">Cashier / Finance Officer</option>
                    <option value="accountant">Accountant</option>
                    <option value="auditor">Read-only Auditor</option>
                  </select>
                </div>
                <div className="field"><label>First Name</label><input className="input" value={staffForm.first_name} onChange={(e) => setStaffForm({ ...staffForm, first_name: e.target.value })} /></div>
                <div className="field"><label>Last Name</label><input className="input" value={staffForm.last_name} onChange={(e) => setStaffForm({ ...staffForm, last_name: e.target.value })} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowStaffModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Add Staff Member</button>
            </div>
          </form>
        </div>
      )}

    </AppShell>
  );
}
