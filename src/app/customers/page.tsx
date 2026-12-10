"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, statusTone } from "@/lib/api";
import type { Branch, PaginatedResponse } from "@/lib/types";

type CustomerRecord = {
  id: string;
  branch: string;
  customer_type: "individual" | "business";
  reference_code: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  tax_id: string;
  marketing_consent: boolean;
  notes: string;
  is_active: boolean;
  created_at: string;
};
type CustomerActivity = {
  id: string;
  activity_type: string;
  summary: string;
  occurred_at: string;
  performed_by_email: string;
};
type FollowUpTask = {
  id: string;
  customer: string;
  title: string;
  notes: string;
  due_at: string;
  status: string;
  completed_at: string | null;
};

type CustomerForm = {
  branch: string;
  customer_type: "individual" | "business";
  reference_code: string;
  full_name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  tax_id: string;
  marketing_consent: boolean;
  notes: string;
};

const blankCustomer: CustomerForm = {
  branch: "",
  customer_type: "individual",
  reference_code: "",
  full_name: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  tax_id: "",
  marketing_consent: false,
  notes: "",
};

export default function CustomersPage() {
  const { activeTenantId } = useAuth();
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [activities, setActivities] = useState<CustomerActivity[]>([]);
  const [tasks, setTasks] = useState<FollowUpTask[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [customerForm, setCustomerForm] = useState<CustomerForm>(blankCustomer);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [activityType, setActivityType] = useState("note");
  const [activitySummary, setActivitySummary] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState("");
  const [taskNotes, setTaskNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const selectedCustomer = customers.find((customer) => customer.id === selectedId) ?? null;
  const filteredCustomers = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return customers;
    return customers.filter((customer) =>
      [customer.full_name, customer.reference_code, customer.phone, customer.email]
        .some((value) => value.toLowerCase().includes(term))
    );
  }, [customers, search]);

  useEffect(() => {
    if (!activeTenantId) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [customerResponse, branchResponse] = await Promise.all([
          apiRequest<PaginatedResponse<CustomerRecord>>("/customers/customers/"),
          apiRequest<PaginatedResponse<Branch>>("/organization/branches/"),
        ]);
        if (cancelled) return;
        setCustomers(customerResponse.results);
        setBranches(branchResponse.results);
        setSelectedId((current) =>
          customerResponse.results.some((customer) => customer.id === current)
            ? current
            : customerResponse.results[0]?.id ?? ""
        );
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to load customers.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [activeTenantId, reloadKey]);

  useEffect(() => {
    if (!activeTenantId || !selectedId) {
      setActivities([]);
      setTasks([]);
      return;
    }
    let cancelled = false;
    async function loadCustomerHistory() {
      try {
        const [activityResponse, taskResponse] = await Promise.all([
          apiRequest<PaginatedResponse<CustomerActivity>>(
            `/customers/customers/${selectedId}/activities/`
          ),
          apiRequest<PaginatedResponse<FollowUpTask>>("/customers/tasks/"),
        ]);
        if (cancelled) return;
        setActivities(activityResponse.results);
        setTasks(taskResponse.results.filter((task) => task.customer === selectedId));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to load customer history.");
      }
    }
    void loadCustomerHistory();
    return () => { cancelled = true; };
  }, [activeTenantId, selectedId, reloadKey]);

  function startCreate() {
    setEditingId(null);
    setCustomerForm({
      ...blankCustomer,
      branch: branches[0]?.id ?? "",
    });
    setShowEditor(true);
  }

  function startEdit() {
    if (!selectedCustomer) return;
    setEditingId(selectedCustomer.id);
    setCustomerForm({
      branch: selectedCustomer.branch,
      customer_type: selectedCustomer.customer_type,
      reference_code: selectedCustomer.reference_code,
      full_name: selectedCustomer.full_name,
      email: selectedCustomer.email,
      phone: selectedCustomer.phone,
      address: selectedCustomer.address,
      city: selectedCustomer.city,
      state: selectedCustomer.state,
      tax_id: selectedCustomer.tax_id,
      marketing_consent: selectedCustomer.marketing_consent,
      notes: selectedCustomer.notes,
    });
    setShowEditor(true);
  }

  async function saveCustomer(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      if (editingId) {
        await apiRequest(`/customers/customers/${editingId}/`, {
          method: "PATCH",
          body: JSON.stringify(customerForm),
        });
        setNotice("Customer profile updated.");
      } else {
        const created = await apiRequest<CustomerRecord>("/customers/customers/", {
          method: "POST",
          body: JSON.stringify(customerForm),
        });
        setSelectedId(created.id);
        setNotice("Customer profile created.");
      }
      setShowEditor(false);
      setReloadKey((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save customer.");
    }
  }

  async function logActivity(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedCustomer) return;
    setError(null);
    try {
      await apiRequest(`/customers/customers/${selectedCustomer.id}/activities/`, {
        method: "POST",
        body: JSON.stringify({
          activity_type: activityType,
          summary: activitySummary,
          occurred_at: new Date().toISOString(),
        }),
      });
      setActivitySummary("");
      setNotice("Customer interaction added to the timeline.");
      setReloadKey((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to log activity.");
    }
  }

  async function createFollowUp(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedCustomer) return;
    setError(null);
    try {
      await apiRequest("/customers/tasks/", {
        method: "POST",
        body: JSON.stringify({
          branch: selectedCustomer.branch,
          customer: selectedCustomer.id,
          title: taskTitle,
          notes: taskNotes,
          due_at: new Date(taskDue).toISOString(),
        }),
      });
      setTaskTitle("");
      setTaskDue("");
      setTaskNotes("");
      setNotice("Follow-up task created.");
      setReloadKey((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create follow-up.");
    }
  }

  async function completeTask(taskId: string) {
    setError(null);
    try {
      await apiRequest(`/customers/tasks/${taskId}/complete/`, { method: "POST" });
      setNotice("Follow-up marked as completed.");
      setReloadKey((value) => value + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to complete follow-up.");
    }
  }

  return (
    <AppShell
      title="Customer Management"
      subtitle="Customer profiles, interaction history and follow-up tasks"
      actions={
        <button className="btn btn-primary btn-sm" type="button" onClick={startCreate}>
          Add customer
        </button>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      {showEditor && (
        <section className="panel" aria-label="Customer profile editor">
          <div className="panel-header">
            <div>
              <h2>{editingId ? "Edit customer profile" : "New customer profile"}</h2>
              <p className="muted">Maintain accurate contact and identification details.</p>
            </div>
            <button className="btn btn-secondary btn-sm" type="button" onClick={() => setShowEditor(false)}>
              Close
            </button>
          </div>
          <form onSubmit={saveCustomer} className="form-grid">
            <label>Customer type
              <select value={customerForm.customer_type} onChange={(e) => setCustomerForm({ ...customerForm, customer_type: e.target.value as "individual" | "business" })}>
                <option value="individual">Individual</option>
                <option value="business">Business / Corporate</option>
              </select>
            </label>
            <label>Branch
              <select required value={customerForm.branch} onChange={(e) => setCustomerForm({ ...customerForm, branch: e.target.value })}>
                <option value="">Select branch</option>
                {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </label>
            <label>Reference code
              <input required value={customerForm.reference_code} onChange={(e) => setCustomerForm({ ...customerForm, reference_code: e.target.value })} />
            </label>
            <label>Full name / company
              <input required value={customerForm.full_name} onChange={(e) => setCustomerForm({ ...customerForm, full_name: e.target.value })} />
            </label>
            <label>Phone
              <input required value={customerForm.phone} onChange={(e) => setCustomerForm({ ...customerForm, phone: e.target.value })} />
            </label>
            <label>Email
              <input type="email" value={customerForm.email} onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })} />
            </label>
            <label>Address
              <input value={customerForm.address} onChange={(e) => setCustomerForm({ ...customerForm, address: e.target.value })} />
            </label>
            <label>City
              <input value={customerForm.city} onChange={(e) => setCustomerForm({ ...customerForm, city: e.target.value })} />
            </label>
            <label>State
              <input value={customerForm.state} onChange={(e) => setCustomerForm({ ...customerForm, state: e.target.value })} />
            </label>
            <label>Tax ID
              <input value={customerForm.tax_id} onChange={(e) => setCustomerForm({ ...customerForm, tax_id: e.target.value })} />
            </label>
            <label className="form-span-2">Notes
              <textarea rows={3} value={customerForm.notes} onChange={(e) => setCustomerForm({ ...customerForm, notes: e.target.value })} />
            </label>
            <label className="checkbox-row">
              <input type="checkbox" checked={customerForm.marketing_consent} onChange={(e) => setCustomerForm({ ...customerForm, marketing_consent: e.target.checked })} />
              Customer has consented to marketing communication
            </label>
            <div className="form-actions">
              <button className="btn btn-primary" type="submit">{editingId ? "Save changes" : "Create customer"}</button>
              <button className="btn btn-secondary" type="button" onClick={() => setShowEditor(false)}>Cancel</button>
            </div>
          </form>
        </section>
      )}

      <div className="content-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Customer register</h2>
              <p className="muted">{customers.length} profiles</p>
            </div>
          </div>
          <input
            aria-label="Search customers"
            placeholder="Search name, reference, phone or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {loading ? <div className="empty-state">Loading customer records…</div> : (
            <div className="record-list">
              {filteredCustomers.map((customer) => (
                <button
                  key={customer.id}
                  type="button"
                  className={`record-list-item${selectedId === customer.id ? " active" : ""}`}
                  onClick={() => setSelectedId(customer.id)}
                >
                  <span>
                    <strong>{customer.full_name}</strong>
                    <small>{customer.reference_code} · {customer.phone}</small>
                  </span>
                  <span className={`badge ${customer.is_active ? "badge-success" : "badge-neutral"}`}>
                    {customer.is_active ? "Active" : "Inactive"}
                  </span>
                </button>
              ))}
              {!filteredCustomers.length && <div className="empty-state">No matching customer records.</div>}
            </div>
          )}
        </section>

        <section className="panel">
          {!selectedCustomer ? (
            <div className="empty-state">Select a customer to view and maintain their record.</div>
          ) : (
            <>
              <div className="panel-header">
                <div>
                  <h2>{selectedCustomer.full_name}</h2>
                  <p className="muted">{selectedCustomer.reference_code} · {selectedCustomer.customer_type}</p>
                </div>
                <button className="btn btn-secondary btn-sm" type="button" onClick={startEdit}>Edit profile</button>
              </div>
              <div className="detail-grid">
                <div><span className="muted">Phone</span><strong>{selectedCustomer.phone}</strong></div>
                <div><span className="muted">Email</span><strong>{selectedCustomer.email || "—"}</strong></div>
                <div><span className="muted">Location</span><strong>{[selectedCustomer.city, selectedCustomer.state].filter(Boolean).join(", ") || "—"}</strong></div>
                <div><span className="muted">Tax ID</span><strong>{selectedCustomer.tax_id || "—"}</strong></div>
              </div>

              <div className="section-divider">
                <h3>Interaction timeline</h3>
                <form onSubmit={logActivity} className="inline-form">
                  <select value={activityType} onChange={(e) => setActivityType(e.target.value)}>
                    <option value="note">Internal note</option>
                    <option value="call">Phone call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">Email</option>
                    <option value="visit">Showroom visit</option>
                    <option value="test_drive">Test drive</option>
                  </select>
                  <input required placeholder="Summarise the interaction" value={activitySummary} onChange={(e) => setActivitySummary(e.target.value)} />
                  <button className="btn btn-primary btn-sm" type="submit">Add activity</button>
                </form>
                {activities.length ? activities.map((activity) => (
                  <article className="timeline-item" key={activity.id}>
                    <div><strong>{activity.activity_type.replace("_", " ")}</strong><span className="muted">{new Date(activity.occurred_at).toLocaleString()}</span></div>
                    <p>{activity.summary}</p>
                    <small className="muted">{activity.performed_by_email}</small>
                  </article>
                )) : <div className="empty-state">No interactions recorded yet.</div>}
              </div>

              <div className="section-divider">
                <h3>Follow-up tasks</h3>
                <form onSubmit={createFollowUp} className="inline-form">
                  <input required placeholder="Follow-up task" value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} />
                  <input required type="datetime-local" value={taskDue} onChange={(e) => setTaskDue(e.target.value)} />
                  <input placeholder="Notes (optional)" value={taskNotes} onChange={(e) => setTaskNotes(e.target.value)} />
                  <button className="btn btn-primary btn-sm" type="submit">Add task</button>
                </form>
                {tasks.length ? tasks.map((task) => (
                  <article className="task-row" key={task.id}>
                    <div><strong>{task.title}</strong><small>{new Date(task.due_at).toLocaleString()}</small></div>
                    <span className={`badge ${statusTone(task.status)}`}>{task.status.replace("_", " ")}</span>
                    {task.status === "pending" && <button className="btn btn-secondary btn-sm" type="button" onClick={() => completeTask(task.id)}>Complete</button>}
                  </article>
                )) : <div className="empty-state">No follow-up tasks for this customer.</div>}
              </div>
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
