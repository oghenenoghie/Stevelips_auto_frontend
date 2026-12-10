"use client";

import React, { useEffect, useRef, useState } from "react";
import { apiRequest, fetchApiHtml } from "@/lib/api";
import type {
  DocumentEmailResult,
  DocumentShareLink,
  InvoiceDocumentSummary,
  PaystackCheckoutResult,
} from "@/lib/types";

interface DocumentModalProps {
  kind: "invoice" | "receipt";
  objectId: string;
  onClose: () => void;
}

function normalizeWhatsAppPhone(raw?: string): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) {
    return `234${digits.slice(1)}`;
  }
  return digits;
}

export function DocumentModal({ kind, objectId, onClose }: DocumentModalProps) {
  const [doc, setDoc] = useState<InvoiceDocumentSummary | null>(null);
  const [html, setHtml] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [shareLink, setShareLink] = useState<DocumentShareLink | null>(null);
  const [sharing, setSharing] = useState(false);

  const [paystackLink, setPaystackLink] = useState<PaystackCheckoutResult | null>(null);
  const [initializingPaystack, setInitializingPaystack] = useState(false);

  const [showEmailForm, setShowEmailForm] = useState(false);
  const [emailTo, setEmailTo] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const endpointBase =
    kind === "invoice" ? `/invoicing/invoices/${objectId}` : `/invoicing/receipts/${objectId}`;

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [summary, renderedHtml] = await Promise.all([
          apiRequest<InvoiceDocumentSummary>(`${endpointBase}/`),
          fetchApiHtml(`${endpointBase}/?style=html`),
        ]);
        if (!active) return;
        setDoc(summary);
        setHtml(renderedHtml);
        setEmailTo(summary.recipient_email || "");
        setLoading(false);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load document.");
        setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [endpointBase]);

  function handlePrint() {
    const win = iframeRef.current?.contentWindow;
    if (win) {
      win.focus();
      win.print();
      return;
    }
    const popup = window.open("", "_blank", "width=900,height=1000");
    if (!popup) return;
    popup.document.open();
    popup.document.write(html);
    popup.document.close();
    popup.focus();
    popup.print();
  }

  async function ensureShareLink(): Promise<DocumentShareLink> {
    if (shareLink) return shareLink;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const link = await apiRequest<DocumentShareLink>(`${endpointBase}/share/`, {
      method: "POST",
      body: JSON.stringify({ base_url: origin }),
    });
    setShareLink(link);
    return link;
  }

  async function handleShare() {
    setSharing(true);
    setError(null);
    setNotice(null);
    try {
      const link = await ensureShareLink();

      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share({
            title: doc ? `${doc.kind_label} ${doc.number}` : "SteveLips Auto Document",
            text: doc
              ? `${doc.kind_label} ${doc.number} (${doc.total}) — includes full Nigeria Customs details`
              : "View invoice/receipt with full customs details",
            url: link.url,
          });
          setNotice("Document shared via device share sheet.");
          return;
        } catch {
          // User dismissed native share sheet; fall back to displaying copyable link.
        }
      }

      if (typeof navigator !== "undefined" && navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(link.url);
          setNotice("Shareable link copied to clipboard (valid for 7 days).");
          return;
        } catch {
          // Clipboard permission denied; link is shown below for manual copy.
        }
      }
      setNotice("Shareable link generated below (valid for 7 days).");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create share link.");
    } finally {
      setSharing(false);
    }
  }

  async function handleWhatsApp() {
    setSharing(true);
    setError(null);
    setNotice(null);
    try {
      const link = await ensureShareLink();
      const phone = normalizeWhatsAppPhone(doc?.customer.phone);
      const vehicleTitle = doc?.vehicles[0]?.title ? ` (${doc.vehicles[0].title})` : "";
      const text =
        `Hello ${doc?.customer.name || "Customer"},\n\n` +
        `Here is your ${doc?.kind_label || "document"} *${doc?.number || ""}*${vehicleTitle} ` +
        `for *${doc?.total || ""}*, including full Nigeria Customs Service clearance details:\n` +
        `${link.url}\n\nThank you for choosing SteveLips Auto.`;
      const waUrl = phone
        ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}`
        : `https://wa.me/?text=${encodeURIComponent(text)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
      setNotice("Opened WhatsApp with your signed document link.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open WhatsApp share.");
    } finally {
      setSharing(false);
    }
  }

  async function handlePaystackCheckout() {
    setInitializingPaystack(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiRequest<PaystackCheckoutResult>(
        `/payments/sales-orders/${objectId}/paystack/initialize/`,
        {
          method: "POST",
          body: JSON.stringify({ email: emailTo.trim() || undefined }),
        }
      );
      setPaystackLink(result);
      setNotice(`Paystack checkout link ready (${result.currency} ${result.amount}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not initialize Paystack checkout.");
    } finally {
      setInitializingPaystack(false);
    }
  }

  async function handleCopyText(value: string, labelText: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice(`${labelText} copied to clipboard.`);
    } catch {
      setNotice(`Copy the ${labelText.toLowerCase()} from the box below.`);
    }
  }

  async function handleSendEmail(e: React.FormEvent) {
    e.preventDefault();
    setSendingEmail(true);
    setError(null);
    setNotice(null);
    try {
      const origin = typeof window !== "undefined" ? window.location.origin : "";
      const result = await apiRequest<DocumentEmailResult>(`${endpointBase}/send-email/`, {
        method: "POST",
        body: JSON.stringify({
          email: emailTo.trim(),
          message: emailMessage.trim(),
          base_url: origin,
        }),
      });
      setNotice(
        `${result.document_number} queued & emailed to ${result.recipient_email} (with full customs details).`
      );
      setShowEmailForm(false);
      setEmailMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to email document.");
    } finally {
      setSendingEmail(false);
    }
  }

  const label = kind === "invoice" ? "Sales Invoice" : "Payment Receipt";

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        style={{ maxWidth: 960, width: "96vw" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3>{doc ? `${doc.kind_label} · ${doc.number}` : label}</h3>
            {doc && (
              <div className="topbar-sub">
                {doc.customer.name} · {doc.total} ·{" "}
                {doc.vehicles[0]?.customs.exists
                  ? `Customs: ${doc.vehicles[0].customs.status}`
                  : "Customs clearance not yet recorded"}
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={loading || !html}
              onClick={handlePrint}
            >
              Print / Save PDF
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={loading || sharing}
              onClick={handleWhatsApp}
            >
              WhatsApp
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={loading || sharing}
              onClick={handleShare}
            >
              {sharing ? "Creating link…" : "Share Link"}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={loading}
              onClick={() => setShowEmailForm((prev) => !prev)}
            >
              {showEmailForm ? "Hide Email" : "Send to Email"}
            </button>
            {kind === "invoice" && doc && !doc.is_paid && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={loading || initializingPaystack}
                onClick={handlePaystackCheckout}
              >
                {initializingPaystack ? "Creating Paystack…" : "Paystack Link"}
              </button>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {error && <div className="alert alert-error">{error}</div>}
          {notice && <div className="alert alert-success">{notice}</div>}

          {shareLink && (
            <div
              className="card"
              style={{
                padding: 12,
                display: "flex",
                gap: 8,
                alignItems: "center",
                flexWrap: "wrap",
                background: "var(--surface-muted, #f5f4ef)",
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 600 }}>Public Share Link:</span>
              <input
                className="input mono"
                readOnly
                value={shareLink.url}
                style={{ flex: 1, minWidth: 240, fontSize: 12 }}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleCopyText(shareLink.url, "Shareable link")}
              >
                Copy
              </button>
              <a
                className="btn btn-secondary btn-sm"
                href={shareLink.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Open
              </a>
            </div>
          )}

          {paystackLink && (
            <div
              className="card"
              style={{
                padding: 12,
                display: "flex",
                gap: 8,
                alignItems: "center",
                flexWrap: "wrap",
                background: "#eef7f1",
              }}
            >
              <span style={{ fontSize: 12, fontWeight: 600 }}>
                Paystack Checkout ({paystackLink.currency} {paystackLink.amount}):
              </span>
              <input
                className="input mono"
                readOnly
                value={paystackLink.authorization_url}
                style={{ flex: 1, minWidth: 240, fontSize: 12 }}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleCopyText(paystackLink.authorization_url, "Paystack link")}
              >
                Copy
              </button>
              <a
                className="btn btn-primary btn-sm"
                href={paystackLink.authorization_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Pay Now
              </a>
            </div>
          )}

          {showEmailForm && (
            <form
              onSubmit={handleSendEmail}
              className="card"
              style={{ padding: 14, display: "grid", gap: 10, background: "#fbfaf6" }}
            >
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <div className="field">
                  <label>Recipient Email</label>
                  <input
                    type="email"
                    className="input"
                    required
                    placeholder="customer@example.ng"
                    value={emailTo}
                    onChange={(e) => setEmailTo(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Personal Note (Optional)</label>
                  <input
                    className="input"
                    placeholder="Thank you for your business…"
                    value={emailMessage}
                    onChange={(e) => setEmailMessage(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowEmailForm(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={sendingEmail}>
                  {sendingEmail ? "Sending…" : "Send Document Email"}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div style={{ padding: 40, textAlign: "center" }} className="topbar-sub">
              Generating printable {label.toLowerCase()} with full customs clearance details…
            </div>
          ) : (
            <iframe
              ref={iframeRef}
              title={doc ? `${doc.kind_label} ${doc.number}` : label}
              srcDoc={html}
              style={{
                width: "100%",
                height: "65vh",
                border: "1px solid var(--border, #e3dfd2)",
                borderRadius: 6,
                background: "#F5F4EF",
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
