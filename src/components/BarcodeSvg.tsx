"use client";

import React, { useEffect, useState } from "react";
import { getStoredTokens } from "@/lib/api";

function vehicleQrUrl(vehicleId: string, style: "qr" | "label" = "qr") {
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "/api/v1";
  return base + "/inventory/vehicles/" + vehicleId + "/barcode/?style=" + style;
}

export function BarcodeSvg({ value, vehicleId }: { value: string; vehicleId: string }) {
  const [svgUrl, setSvgUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    async function load() {
      try {
        const { access } = getStoredTokens();
        const response = await fetch(vehicleQrUrl(vehicleId), {
          headers: access ? { Authorization: "Bearer " + access } : {},
        });
        if (!response.ok) throw new Error("Unable to load vehicle QR code.");
        objectUrl = URL.createObjectURL(await response.blob());
        if (active) setSvgUrl(objectUrl);
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [vehicleId]);

  if (failed) return <span className="mono">{value}</span>;
  if (!svgUrl) return <div style={{ width: 180, height: 180, display: "grid", placeItems: "center" }}>Loading QR…</div>;
  return <img src={svgUrl} alt={"Vehicle QR code for " + value} style={{ width: 180, maxWidth: "100%", height: "auto", display: "block" }} />;
}

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export async function printVehicleBarcodeLabel(params: {
  vehicleId: string;
  barcode: string;
  title: string;
  stockNumber: string;
  vin: string;
  priceDisplay: string;
  branchName?: string;
}) {
  const { access } = getStoredTokens();
  const response = await fetch(vehicleQrUrl(params.vehicleId, "label"), {
    headers: access ? { Authorization: "Bearer " + access } : {},
  });
  if (!response.ok) throw new Error("Unable to generate the vehicle QR label.");
  const svg = await response.text();
  const win = window.open("", "_blank", "width=520,height=620");
  if (!win) return;
  win.document.open();
  win.document.write(
    '<!doctype html><html><head><meta charset="utf-8"/><title>Vehicle QR Tag — ' +
      escapeHtml(params.stockNumber) +
      '</title><style>body{font-family:Arial,sans-serif;margin:24px;background:#fff;display:grid;place-items:start center}.label{width:min(400px,100%)}.label svg{width:100%;height:auto}@media print{body{margin:0}.label{width:100%}}</style></head><body><div class="label">' +
      svg +
      '</div><script>window.onload=function(){window.print();};</script></body></html>'
  );
  win.document.close();
}
