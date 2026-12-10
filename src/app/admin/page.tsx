"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { apiRequest } from "@/lib/api";
import type {
  AuditEvent,
  Branch,
  PaginatedResponse,
  TenantMembership,
} from "@/lib/types";

export default function AdminPage() {
  const { activeTenantId, activeMembership } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [memberships, setMemberships] = useState<TenantMembership[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [showBranchModal, setShowBranchModal] = useState(false);
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [editingMembership, setEditingMembership] = useState<TenantMembership | null>(null);
  const [membershipForm, setMembershipForm] = useState({
    role: "sales_rep",
    all_branches: true,
    branch_ids: [] as string[],
    is_active: true,
  });
  const [savingMembership, setSavingMembership] = useState(false);

  const [branchForm, setBranchForm] = useState({
    name: "",
    code: "",
    city: "",
    state: "",
    is_headquarters: false,
  });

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
        const [branchR, memberR, auditR] = await Promise.all([
          apiRequest<PaginatedResponse<Branch>>("/organization/branches/"),
          apiRequest<PaginatedResponse<TenantMembership>>("/accounts/memberships/").catch(() => null),
          apiRequest<PaginatedResponse<AuditEvent>>("/audit/events/").catch(() => null),
        ]);
        if (cancelled) return;
        setBranches(branchR.results);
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

  async function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/organization/branches/", {
        method: "POST",
        body: JSON.stringify(branchForm),
      });
      setShowBranchModal(false);
      setBranchForm({ name: "", code: "", city: "", state: "", is_headquarters: false });
      setNotice("Branch created.");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create branch.");
    }
  }

  function openMembershipEditor(membership: TenantMembership) {
    setEditingMembership(membership);
    setMembershipForm({
      role: membership.role,
      all_branches: membership.all_branches,
      branch_ids: membership.assigned_branch_ids,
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
      subtitle="Manage dealership branches, staff access, and the immutable audit trail"
      actions={
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {activeMembership?.role === "owner" && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowBranchModal(true)}>
                + Branch
              </button>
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
                <h2>Dealership Branches</h2>
                <span className="topbar-sub">{branches.length} branches</span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Branch Name</th>
                      <th>Location</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {branches.map((b) => (
                      <tr key={b.id}>
                        <td className="mono">{b.code}</td>
                        <td>
                          <strong>{b.name}</strong>
                          {b.is_headquarters && (
                            <span className="topbar-sub" style={{ marginLeft: 8 }}>HQ</span>
                          )}
                        </td>
                        <td>{[b.city, b.state].filter(Boolean).join(", ") || "—"}</td>
                        <td>
                          <span className={`badge ${b.is_active ? "badge-success" : "badge-neutral"}`}>
                            {b.is_active ? "active" : "inactive"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>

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
                        <th>Branch Scope</th>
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
                          <td className="topbar-sub">
                            {m.all_branches ? "All branches" : `${m.assigned_branch_ids.length} assigned`}
                          </td>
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

      {showBranchModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleCreateBranch}>
            <div className="modal-header">
              <h3>Add Dealership Branch</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowBranchModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label>Branch Name</label><input className="input" required placeholder="Lekki Phase 1" value={branchForm.name} onChange={(e) => setBranchForm({ ...branchForm, name: e.target.value })} /></div>
                <div className="field"><label>Branch Code</label><input className="input mono" required placeholder="LK1" value={branchForm.code} onChange={(e) => setBranchForm({ ...branchForm, code: e.target.value })} /></div>
                <div className="field"><label>City</label><input className="input" value={branchForm.city} onChange={(e) => setBranchForm({ ...branchForm, city: e.target.value })} /></div>
                <div className="field"><label>State</label><input className="input" value={branchForm.state} onChange={(e) => setBranchForm({ ...branchForm, state: e.target.value })} /></div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowBranchModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Create Branch</button>
            </div>
          </form>
        </div>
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
                    <option value="branch_manager">Branch Manager</option>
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
                  <label><input type="checkbox" checked={membershipForm.all_branches} onChange={(e) => setMembershipForm((current) => ({ ...current, all_branches: e.target.checked, branch_ids: e.target.checked ? [] : current.branch_ids }))} /> Access to all branches</label>
                </div>
              </div>
              {!membershipForm.all_branches && (
                <div className="field" style={{ marginTop: 16 }}>
                  <label>Assigned branches</label>
                  <div className="form-grid">
                    {branches.map((branch) => (
                      <label key={branch.id}>
                        <input
                          type="checkbox"
                          checked={membershipForm.branch_ids.includes(branch.id)}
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
