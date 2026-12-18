"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, statusTone } from "@/lib/api";
import type {
  Customer,
  DocumentRecord,
  NotificationItem,
  PaginatedResponse,
  SalesOrder,
  Vehicle,
} from "@/lib/types";

export default function DocumentsAndInboxPage() {
  const { activeTenantId } = useAuth();
  const [tab, setTab] = useState<"documents" | "notifications">("documents");
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [salesOrders, setSalesOrders] = useState<SalesOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showNotifyModal, setShowNotifyModal] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [uploadForm, setUploadForm] = useState({
    category: "customs_duty",
    resource_type: "Vehicle",
    resource_id: "",
    title: "",
  });

  const [notifyForm, setNotifyForm] = useState({
    channel: "email",
    recipient_email: "",
    event_type: "manual.notice",
    subject: "",
    body: "",
  });

  useEffect(() => {
    if (!activeTenantId) return;
    let cancelled = false;

    async function fetchAll() {
      try {
        const [docR, notifR, orderR, customerR, vehicleR] = await Promise.all([
          apiRequest<PaginatedResponse<DocumentRecord>>("/documents/"),
          apiRequest<PaginatedResponse<NotificationItem>>("/notifications/"),
          apiRequest<PaginatedResponse<SalesOrder>>("/sales/orders/").catch(() => ({ results: [] as SalesOrder[] })),
          apiRequest<PaginatedResponse<Customer>>("/customers/customers/").catch(() => ({ results: [] as Customer[] })),
          apiRequest<PaginatedResponse<Vehicle>>("/inventory/vehicles/").catch(() => ({ results: [] as Vehicle[] })),
        ]);
        if (cancelled) return;
        setDocuments(docR.results);
        setNotifications(notifR.results);
        setSalesOrders(orderR.results);
        setCustomers(customerR.results);
        setVehicles(vehicleR.results);
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load documents & inbox.");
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

  function linkedRecordLabel(doc: DocumentRecord): string {
    if (!doc.resource_id || !doc.resource_type) return "Unlinked";
    if (doc.resource_type === "SalesOrder") {
      const order = salesOrders.find((item) => item.id === doc.resource_id);
      return order ? `Order ${order.order_number}` : "Sales order";
    }
    if (doc.resource_type === "Customer") {
      const customer = customers.find((item) => item.id === doc.resource_id);
      return customer ? customer.full_name : "Customer";
    }
    if (doc.resource_type === "Vehicle") {
      const vehicle = vehicles.find((item) => item.id === doc.resource_id);
      return vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model} · ${vehicle.stock_number}` : "Vehicle";
    }
    return doc.resource_type;
  }

  async function handleUploadDocument(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setError("Choose a JPEG, PNG, WebP, or PDF file to upload.");
      return;
    }
    setError(null);
    setNotice(null);
    try {
      const presign = await apiRequest<{
        document: DocumentRecord;
        upload: { url: string; method: string; headers: Record<string, string>; provider: string };
      }>("/documents/presign-upload/", {
        method: "POST",
        body: JSON.stringify({
          category: uploadForm.category,
          resource_type: uploadForm.resource_type,
          resource_id: uploadForm.resource_id,
          title: uploadForm.title || selectedFile.name,
          original_filename: selectedFile.name,
          content_type: selectedFile.type || "application/pdf",
          file_size_bytes: selectedFile.size,
        }),
      });

      if (presign.upload.provider === "s3") {
        const putRes = await fetch(presign.upload.url, {
          method: presign.upload.method,
          headers: presign.upload.headers,
          body: selectedFile,
        });
        if (!putRes.ok) {
          throw new Error(`Object storage PUT failed (${putRes.status})`);
        }
      }

      await apiRequest(`/documents/${presign.document.id}/confirm-upload/`, { method: "POST" });
      setShowUploadModal(false);
      setSelectedFile(null);
      setUploadForm((p) => ({ ...p, title: "", resource_id: "" }));
      setNotice("Document uploaded and verified.");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    }
  }

  async function handleDownloadDocument(docId: string) {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ url: string; provider: string; expires_in: number }>(
        `/documents/${docId}/download-url/`
      );
      setNotice(`Signed ${res.provider} download URL issued (expires in ${res.expires_in}s, audited).`);
      if (res.provider === "s3") {
        window.open(res.url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to generate download URL.");
    }
  }

  async function handleMarkRead(notifId: string) {
    try {
      await apiRequest(`/notifications/${notifId}/read/`, { method: "POST" });
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark read.");
    }
  }

  async function handleSendNotification(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/notifications/send/", {
        method: "POST",
        body: JSON.stringify(notifyForm),
      });
      setShowNotifyModal(false);
      setNotifyForm({
        channel: "email",
        recipient_email: "",
        event_type: "manual.notice",
        subject: "",
        body: "",
      });
      setNotice("Notification queued for delivery.");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send notification.");
    }
  }

  return (
    <AppShell
      title="Invoice Uploads & Documents"
      subtitle="Central file register for invoices and supporting records, with secure uploads and notifications"
      actions={
        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowNotifyModal(true)}
          >
            + Send Notice
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowUploadModal(true)}
          >
            + Upload Document
          </button>
        </div>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {notice && <div className="alert alert-success">{notice}</div>}

      <div className="filter-pills">
        <button
          type="button"
          className={`pill${tab === "documents" ? " active" : ""}`}
          onClick={() => setTab("documents")}
        >
          Private Documents ({documents.length})
        </button>
        <button
          type="button"
          className={`pill${tab === "notifications" ? " active" : ""}`}
          onClick={() => setTab("notifications")}
        >
          Notifications Inbox ({notifications.length})
        </button>
      </div>

      <section className="panel">
        {loading ? (
          <div className="empty-state">Loading documents &amp; notifications...</div>
        ) : tab === "documents" ? (
          documents.length === 0 ? (
            <div className="empty-state">No private documents uploaded yet.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title / File</th>
                    <th>Category</th>
                    <th>Linked Record</th>
                    <th>Status</th>
                    <th>Uploaded By</th>
                    <th className="text-right">Size</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {documents.map((doc) => (
                    <tr key={doc.id}>
                      <td>
                        <strong>{doc.title}</strong>
                        <div className="topbar-sub mono">{doc.original_filename}</div>
                      </td>
                      <td style={{ textTransform: "capitalize" }}>
                        {doc.category.replace("_", " ")}
                      </td>
                      <td>{linkedRecordLabel(doc)}</td>
                      <td>
                        <span className={`badge ${statusTone(doc.status)}`}>{doc.status}</span>
                      </td>
                      <td>{doc.uploaded_by_email}</td>
                      <td className="text-right mono">
                        {(doc.file_size_bytes / 1024).toFixed(1)} KB
                      </td>
                      <td className="text-right">
                        {doc.status === "uploaded" ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleDownloadDocument(doc.id)}
                          >
                            Signed URL
                          </button>
                        ) : (
                          <span className="topbar-sub">Pending</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : notifications.length === 0 ? (
          <div className="empty-state">Your dealership inbox is empty.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th>Channel</th>
                  <th>Event</th>
                  <th>Status</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((n) => (
                  <tr key={n.id}>
                    <td>
                      <strong>{n.subject}</strong>
                      <div className="topbar-sub">{n.body}</div>
                    </td>
                    <td style={{ textTransform: "capitalize" }}>{n.channel.replace("_", " ")}</td>
                    <td className="mono" style={{ fontSize: 12 }}>
                      {n.event_type}
                    </td>
                    <td>
                      <span className={`badge ${statusTone(n.status)}`}>{n.status}</span>
                    </td>
                    <td className="text-right">
                      {n.status !== "read" ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleMarkRead(n.id)}
                        >
                          Mark Read
                        </button>
                      ) : (
                        <span className="topbar-sub">Read</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showUploadModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleUploadDocument}>
            <div className="modal-header">
              <h3>Upload Private Document</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowUploadModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="documents-f1">Title</label>
                  <input id="documents-f1" className="input" required placeholder="Customs Duty Certificate" value={uploadForm.title} onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="documents-f2">Category</label>
                  <select id="documents-f2" className="select" value={uploadForm.category} onChange={(e) => setUploadForm({ ...uploadForm, category: e.target.value, resource_type: e.target.value === "invoice" ? "SalesOrder" : uploadForm.resource_type || "Vehicle", resource_id: "" })}>
                    <option value="customs_duty">Customs Duty</option>
                    <option value="vehicle_image">Vehicle Image</option>
                    <option value="vehicle_title">Vehicle Title</option>
                    <option value="inspection_photo">Inspection Photo</option>
                    <option value="invoice">Invoice Upload</option>
                    <option value="sales_receipt">Sales Receipt</option>
                    <option value="handover_form">Handover Form</option>
                    <option value="customer_id">Customer ID</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="documents-f3">Attach To</label>
                  <select id="documents-f3"
                    className="select"
                    value={uploadForm.resource_type}
                    onChange={(e) => setUploadForm({ ...uploadForm, resource_type: e.target.value, resource_id: "" })}
                  >
                    <option value="">No linked record</option>
                    <option value="SalesOrder">Sales Order / Invoice</option>
                    <option value="Customer">Customer</option>
                    <option value="Vehicle">Vehicle</option>
                  </select>
                </div>
                {uploadForm.resource_type === "SalesOrder" && (
                  <div className="field">
                    <label htmlFor="documents-f4">Sales Order</label>
                    <select id="documents-f4" className="select" required value={uploadForm.resource_id} onChange={(e) => setUploadForm({ ...uploadForm, resource_id: e.target.value })}>
                      <option value="">Select sales order</option>
                      {salesOrders.map((order) => (
                        <option key={order.id} value={order.id}>
                          {order.order_number} · {order.currency} {order.net_total} · {order.status}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {uploadForm.resource_type === "Customer" && (
                  <div className="field">
                    <label htmlFor="documents-f5">Customer</label>
                    <select id="documents-f5" className="select" required value={uploadForm.resource_id} onChange={(e) => setUploadForm({ ...uploadForm, resource_id: e.target.value })}>
                      <option value="">Select customer</option>
                      {customers.map((customer) => (
                        <option key={customer.id} value={customer.id}>
                          {customer.full_name} · {customer.phone}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                {uploadForm.resource_type === "Vehicle" && (
                  <div className="field">
                    <label htmlFor="documents-f6">Vehicle</label>
                    <select id="documents-f6" className="select" required value={uploadForm.resource_id} onChange={(e) => setUploadForm({ ...uploadForm, resource_id: e.target.value })}>
                      <option value="">Select vehicle</option>
                      {vehicles.map((vehicle) => (
                        <option key={vehicle.id} value={vehicle.id}>
                          {vehicle.year} {vehicle.make} {vehicle.model} · {vehicle.stock_number}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="field">
                  <label htmlFor="documents-f7">File (PDF / JPEG / PNG / WebP, max 15 MB)</label>
                  <input id="documents-f7"
                    type="file"
                    className="input"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    required
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowUploadModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Upload Securely</button>
            </div>
          </form>
        </div>
      )}

      {showNotifyModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={handleSendNotification}>
            <div className="modal-header">
              <h3>Send Dealership Notification</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowNotifyModal(false)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label htmlFor="documents-f8">Recipient Email</label>
                <input id="documents-f8" type="email" className="input" required value={notifyForm.recipient_email} onChange={(e) => setNotifyForm({ ...notifyForm, recipient_email: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="documents-f9">Subject</label>
                <input id="documents-f9" className="input" required value={notifyForm.subject} onChange={(e) => setNotifyForm({ ...notifyForm, subject: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="documents-f10">Message Body</label>
                <textarea id="documents-f10" className="input" rows={4} required value={notifyForm.body} onChange={(e) => setNotifyForm({ ...notifyForm, body: e.target.value })} />
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setShowNotifyModal(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Queue Email</button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
