"use client";

import React, { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { BarcodeSvg, printVehicleBarcodeLabel } from "@/components/BarcodeSvg";
import { CustomsModal } from "@/components/CustomsModal";
import { useAuth } from "@/context/AuthContext";
import { apiRequest, formatMoney, statusTone } from "@/lib/api";
import type {
  Branch,
  PaginatedResponse,
  Vehicle,
  VehicleBarcodeLookup,
} from "@/lib/types";

const STATUS_FILTERS = ["all", "available", "inspection", "reserved", "sold", "draft"];

const NEXT_STATUS: Record<string, string | null> = {
  draft: "inspection",
  inspection: "available",
  available: "reserved",
  reserved: "available",
  sold: null,
  archived: null,
};

interface BrowserBarcodeDetector {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue: string }>>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BrowserBarcodeDetector;
}

interface VehiclePhotoDocument {
  id: string;
  title: string;
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  sort_order: number;
  status: string;
  uploaded_at: string | null;
  created_at: string;
  downloadUrl?: string;
}

interface VehicleRecordDocument extends VehiclePhotoDocument {
  category: string;
}

interface PresignedVehicleUpload {
  document: { id: string };
  upload: {
    url: string;
    method: string;
    headers: Record<string, string>;
  };
}

export default function InventoryPage() {
  const { activeTenantId } = useAuth();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);

  // Barcode scan & vehicle dossier state
  const [quickCode, setQuickCode] = useState("");
  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanInput, setScanInput] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [dossier, setDossier] = useState<VehicleBarcodeLookup | null>(null);
  const [vehiclePhotos, setVehiclePhotos] = useState<VehiclePhotoDocument[]>([]);
  const [photosLoading, setPhotosLoading] = useState(false);
  const [photoUploadBusy, setPhotoUploadBusy] = useState(false);
  const [photoMetadataSavingId, setPhotoMetadataSavingId] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [vehicleDocuments, setVehicleDocuments] = useState<VehicleRecordDocument[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentUploadBusy, setDocumentUploadBusy] = useState(false);
  const [documentError, setDocumentError] = useState<string | null>(null);
  const [editVehicle, setEditVehicle] = useState<Vehicle | null>(null);
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [editSaving, setEditSaving] = useState(false);
  const [customsVehicle, setCustomsVehicle] = useState<Pick<
    Vehicle,
    "id" | "stock_number" | "year" | "make" | "model" | "trim" | "vin"
  > | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [form, setForm] = useState({
    branch: "",
    stock_number: "",
    barcode: "",
    vin: "",
    engine_number: "",
    make: "",
    model: "",
    trim: "",
    year: "2022",
    mileage: "25000",
    colour: "",
    condition: "foreign_used",
    transmission: "automatic",
    fuel_type: "petrol",
    description: "",
    purchase_price: "0.00",
    landed_cost: "0.00",
    asking_price: "0.00",
  });

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!activeTenantId) return;
    let cancelled = false;

    async function fetchInventory() {
      try {
        const params = new URLSearchParams();
        if (statusFilter !== "all") params.set("status", statusFilter);
        if (search.trim()) params.set("q", search.trim());
        const query = params.toString() ? `?${params.toString()}` : "";

        const [vehResp, branchResp] = await Promise.all([
          apiRequest<PaginatedResponse<Vehicle>>(`/inventory/vehicles/${query}`),
          apiRequest<PaginatedResponse<Branch>>("/organization/branches/"),
        ]);
        if (cancelled) return;
        setVehicles(vehResp.results);
        setBranches(branchResp.results);
        setForm((prev) =>
          prev.branch ? prev : { ...prev, branch: branchResp.results[0]?.id || "" }
        );
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Unable to load inventory.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchInventory();
    return () => {
      cancelled = true;
    };
  }, [activeTenantId, statusFilter, search, reloadKey]);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  async function lookupVehicleByCode(rawCode: string) {
    const code = rawCode.trim();
    if (!code) return;
    setLookupLoading(true);
    setLookupError(null);
    setError(null);
    try {
      const result = await apiRequest<VehicleBarcodeLookup>(
        `/inventory/vehicles/lookup-barcode/?code=${encodeURIComponent(code)}`
      );
      stopCamera();
      setScanModalOpen(false);
      setDossier(result);
      void loadVehiclePhotos(result.vehicle);
      void loadVehicleDocuments(result.vehicle);
      setQuickCode("");
      setScanInput("");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : `No vehicle matched barcode "${code}".`;
      setLookupError(message);
      setError(message);
    } finally {
      setLookupLoading(false);
    }
  }

  async function startCameraScanner() {
    setCameraNotice(null);
    setLookupError(null);
    const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
      .BarcodeDetector;
    if (!ctor || !navigator.mediaDevices?.getUserMedia) {
      setCameraNotice(
        "Live camera barcode detection requires Chrome/Edge with camera permission. You can scan with a USB/Bluetooth barcode scanner or type the code below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      setCameraNotice("Camera access was denied or unavailable. Enter or USB-scan the code below.");
    }
  }

  useEffect(() => {
    if (!cameraActive || !streamRef.current || !videoRef.current) return;
    const videoEl = videoRef.current;
    videoEl.srcObject = streamRef.current;
    void videoEl.play().catch(() => undefined);

    const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
      .BarcodeDetector;
    if (!ctor) return;
    const detector = new ctor({
      formats: ["code_128", "code_39", "qr_code", "ean_13", "codabar"],
    });

    let active = true;
    const timer = window.setInterval(async () => {
      if (!active || videoEl.readyState < 2) return;
      try {
        const found = await detector.detect(videoEl);
        const value = found[0]?.rawValue?.trim();
        if (value && active) {
          active = false;
          window.clearInterval(timer);
          void lookupVehicleByCode(value);
        }
      } catch {
        // Ignore transient frame decode errors
      }
    }, 350);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraActive]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  async function handleCreateVehicle(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest<Vehicle>("/inventory/vehicles/", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          year: Number.parseInt(form.year, 10),
          mileage: Number.parseInt(form.mileage, 10) || 0,
        }),
      });
      setShowModal(false);
      setForm((prev) => ({
        ...prev,
        stock_number: "",
        barcode: "",
        vin: "",
        make: "",
        model: "",
        trim: "",
        engine_number: "",
        colour: "",
        description: "",
      }));
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to register vehicle.");
    }
  }


  async function loadVehiclePhotos(vehicle: Vehicle) {
    setPhotosLoading(true);
    setPhotoError(null);
    try {
      const params = new URLSearchParams({
        category: "vehicle_image",
        resource_type: "Vehicle",
        resource_id: vehicle.id,
      });
      const response = await apiRequest<PaginatedResponse<VehiclePhotoDocument>>(
        `/documents/?${params.toString()}`
      );
      const uploaded = response.results.filter((item) => item.status === "uploaded");
      const withUrls = await Promise.all(
        uploaded.map(async (item) => {
          const result = await apiRequest<{ url: string }>(
            `/documents/${item.id}/download-url/`
          );
          return { ...item, downloadUrl: result.url };
        })
      );
      setVehiclePhotos(
        withUrls.sort(
          (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
        )
      );
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Unable to load vehicle photos.");
    } finally {
      setPhotosLoading(false);
    }
  }

  async function handleVehiclePhotoUpload(files: FileList | null) {
    if (!files?.length || !dossier) return;
    setPhotoUploadBusy(true);
    setPhotoError(null);
    try {
      for (const file of Array.from(files)) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          throw new Error(`${file.name}: use JPG, PNG, or WebP images.`);
        }
        if (file.size > 15 * 1024 * 1024) {
          throw new Error(`${file.name}: image must be 15 MB or smaller.`);
        }
        const prepared = await apiRequest<PresignedVehicleUpload>("/documents/presign-upload/", {
          method: "POST",
          body: JSON.stringify({
            branch: dossier.vehicle.branch_id,
            category: "vehicle_image",
            resource_type: "Vehicle",
            resource_id: dossier.vehicle.id,
            title: file.name,
            original_filename: file.name,
            content_type: file.type,
            file_size_bytes: file.size,
          }),
        });
        const uploadResponse = await fetch(prepared.upload.url, {
          method: prepared.upload.method,
          headers: prepared.upload.headers,
          body: file,
        });
        if (!uploadResponse.ok) {
          throw new Error(`Storage upload failed for ${file.name} (${uploadResponse.status}).`);
        }
        await apiRequest(`/documents/${prepared.document.id}/confirm-upload/`, {
          method: "POST",
        });
      }
      await loadVehiclePhotos(dossier.vehicle);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Photo upload failed.");
    } finally {
      setPhotoUploadBusy(false);
    }
  }

  async function handleVehiclePhotoMetadata(
    event: React.FormEvent<HTMLFormElement>,
    photo: VehiclePhotoDocument
  ) {
    event.preventDefault();
    if (!dossier) return;
    const formData = new FormData(event.currentTarget);
    const title = String(formData.get("title") || "").trim();
    const sortOrder = Number(formData.get("sort_order"));
    if (!title) {
      setPhotoError("Enter a caption for this photo.");
      return;
    }
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 10000) {
      setPhotoError("Gallery order must be a whole number between 0 and 10,000.");
      return;
    }
    setPhotoMetadataSavingId(photo.id);
    setPhotoError(null);
    try {
      await apiRequest(`/documents/${photo.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ title, sort_order: sortOrder }),
      });
      await loadVehiclePhotos(dossier.vehicle);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Unable to update photo details.");
    } finally {
      setPhotoMetadataSavingId(null);
    }
  }

  async function loadVehicleDocuments(vehicle: Vehicle) {
    setDocumentsLoading(true);
    setDocumentError(null);
    try {
      const params = new URLSearchParams({
        resource_type: "Vehicle",
        resource_id: vehicle.id,
      });
      const response = await apiRequest<PaginatedResponse<VehicleRecordDocument>>(
        `/documents/?${params.toString()}`
      );
      const uploaded = response.results.filter(
        (item) => item.status === "uploaded" && item.category !== "vehicle_image"
      );
      const withUrls = await Promise.all(
        uploaded.map(async (item) => {
          const result = await apiRequest<{ url: string }>(
            `/documents/${item.id}/download-url/`
          );
          return { ...item, downloadUrl: result.url };
        })
      );
      setVehicleDocuments(withUrls);
    } catch (err) {
      setDocumentError(err instanceof Error ? err.message : "Unable to load vehicle documents.");
    } finally {
      setDocumentsLoading(false);
    }
  }

  async function handleVehicleDocumentUpload(files: FileList | null, category: string) {
    if (!files?.length || !dossier) return;
    setDocumentUploadBusy(true);
    setDocumentError(null);
    try {
      for (const file of Array.from(files)) {
        const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
        if (!allowed.includes(file.type)) {
          throw new Error(`${file.name}: use PDF, JPG, PNG, or WebP files.`);
        }
        if (file.size > 15 * 1024 * 1024) {
          throw new Error(`${file.name}: file must be 15 MB or smaller.`);
        }
        const prepared = await apiRequest<PresignedVehicleUpload>("/documents/presign-upload/", {
          method: "POST",
          body: JSON.stringify({
            branch: dossier.vehicle.branch_id,
            category,
            resource_type: "Vehicle",
            resource_id: dossier.vehicle.id,
            title: file.name,
            original_filename: file.name,
            content_type: file.type,
            file_size_bytes: file.size,
          }),
        });
        const uploadResponse = await fetch(prepared.upload.url, {
          method: prepared.upload.method,
          headers: prepared.upload.headers,
          body: file,
        });
        if (!uploadResponse.ok) {
          throw new Error(`Storage upload failed for ${file.name} (${uploadResponse.status}).`);
        }
        await apiRequest(`/documents/${prepared.document.id}/confirm-upload/`, {
          method: "POST",
        });
      }
      await loadVehicleDocuments(dossier.vehicle);
    } catch (err) {
      setDocumentError(err instanceof Error ? err.message : "Document upload failed.");
    } finally {
      setDocumentUploadBusy(false);
    }
  }

  function openVehicleEditor(vehicle: Vehicle) {
    setEditVehicle(vehicle);
    setEditForm({
      branch: vehicle.branch_id,
      stock_number: vehicle.stock_number,
      barcode: vehicle.barcode,
      vin: vehicle.vin,
      engine_number: vehicle.engine_number || "",
      make: vehicle.make,
      model: vehicle.model,
      trim: vehicle.trim || "",
      year: String(vehicle.year),
      mileage: String(vehicle.mileage),
      colour: vehicle.colour || "",
      condition: vehicle.condition,
      transmission: vehicle.transmission,
      fuel_type: vehicle.fuel_type,
      description: vehicle.description || "",
      purchase_price: vehicle.purchase_price,
      landed_cost: vehicle.landed_cost,
      asking_price: vehicle.asking_price,
    });
  }

  async function handleUpdateVehicle(event: React.FormEvent) {
    event.preventDefault();
    if (!editVehicle) return;
    setEditSaving(true);
    setError(null);
    try {
      const updated = await apiRequest<Vehicle>(`/inventory/vehicles/${editVehicle.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          ...editForm,
          year: Number.parseInt(editForm.year, 10),
          mileage: Number.parseInt(editForm.mileage, 10) || 0,
        }),
      });
      setEditVehicle(null);
      setDossier((current) =>
        current && current.vehicle.id === updated.id ? { ...current, vehicle: updated } : current
      );
      setReloadKey((key) => key + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update vehicle record.");
    } finally {
      setEditSaving(false);
    }
  }

  async function handleTransition(vehicleId: string, toStatus: string, refreshCode?: string) {
    setError(null);
    try {
      await apiRequest(`/inventory/vehicles/${vehicleId}/transition/`, {
        method: "POST",
        body: JSON.stringify({ to_status: toStatus, notes: "Updated via web portal" }),
      });
      setReloadKey((k) => k + 1);
      if (refreshCode) {
        void lookupVehicleByCode(refreshCode);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Status transition rejected.");
    }
  }

  const branchById = new Map(branches.map((b) => [b.id, b.name]));

  return (
    <AppShell
      title="Vehicle Inventory"
      subtitle="Search, scan car barcodes, print key tags, and manage dealership stock"
      actions={
        <div style={{ display: "flex", gap: 8 }}>
          <button
            id="btn-scan-barcode"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setLookupError(null);
              setCameraNotice(null);
              setScanModalOpen(true);
            }}
          >
            Scan Barcode
          </button>
          <button
            id="btn-add-vehicle"
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowModal(true)}
          >
            + Register Vehicle
          </button>
        </div>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}

      <section className="panel" style={{ marginBottom: 16 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookupVehicleByCode(quickCode);
          }}
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 10,
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ flex: "1 1 280px" }}>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 4 }}>
              Quick Barcode / VIN Lookup (USB Scanner Ready)
            </div>
            <div className="topbar-sub">
              Scan a vehicle&apos;s Code 128 tag, door-jamb VIN barcode, or enter its stock number to
              retrieve full car specifications, inspection, valuation, and movement history.
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flex: "1 1 320px", maxWidth: 460 }}>
            <input
              id="barcode-quick-input"
              className="input mono"
              placeholder="Scan or enter SLA-... / VIN / Stock #"
              value={quickCode}
              onChange={(e) => setQuickCode(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={lookupLoading || !quickCode.trim()}
            >
              {lookupLoading ? "Looking up..." : "Retrieve Car"}
            </button>
          </div>
        </form>
      </section>

      <div className="toolbar">
        <div className="filter-pills" role="tablist" aria-label="Vehicle status filter">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              className={`pill${statusFilter === st ? " active" : ""}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === "all" ? "All Stock" : st}
            </button>
          ))}
        </div>
        <div style={{ width: 290 }}>
          <input
            id="inventory-search"
            type="search"
            className="input"
            placeholder="Filter by barcode, VIN, stock #, make..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <section className="panel">
        {loading ? (
          <div className="empty-state">Loading vehicles...</div>
        ) : vehicles.length === 0 ? (
          <div className="empty-state">No vehicles match the current filter.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Stock # / Barcode / VIN</th>
                  <th>Vehicle</th>
                  <th>Branch</th>
                  <th>Status</th>
                  <th className="text-right">Landed Cost</th>
                  <th className="text-right">Asking Price</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => {
                  const nextStatus = NEXT_STATUS[v.status];
                  return (
                    <tr key={v.id}>
                      <td>
                        <div className="mono" style={{ fontWeight: 600 }}>
                          {v.stock_number}
                        </div>
                        <div
                          className="mono"
                          style={{ fontSize: 11, color: "#11241e", fontWeight: 600 }}
                        >
                          {v.barcode}
                        </div>
                        <div className="topbar-sub mono">{v.vin}</div>
                      </td>
                      <td>
                        <strong>
                          {v.year} {v.make} {v.model} {v.trim}
                        </strong>
                        <div className="topbar-sub">
                          {v.colour || "—"} · {v.mileage.toLocaleString()} km
                        </div>
                      </td>
                      <td>{v.branch_name || branchById.get(v.branch_id) || "—"}</td>
                      <td>
                        <span className={`badge ${statusTone(v.status)}`}>{v.status}</span>
                      </td>
                      <td className="text-right mono">{formatMoney(v.landed_cost, v.currency)}</td>
                      <td className="text-right mono">
                        <strong>{formatMoney(v.asking_price, v.currency)}</strong>
                      </td>
                      <td className="text-right">
                        <div style={{ display: "inline-flex", gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void lookupVehicleByCode(v.barcode)}
                          >
                            Barcode &amp; Info
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setCustomsVehicle(v)}
                          >
                            Customs
                          </button>
                          {nextStatus && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => void handleTransition(v.id, nextStatus)}
                            >
                              Move to {nextStatus}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Camera & USB Barcode Scan Modal */}
      {scanModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Scan vehicle barcode"
        >
          <div className="modal">
            <div className="modal-header">
              <h3>Scan Vehicle Barcode</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  stopCamera();
                  setScanModalOpen(false);
                }}
              >
                Close
              </button>
            </div>
            <div className="modal-body" style={{ display: "grid", gap: 14 }}>
              {lookupError && <div className="alert alert-error">{lookupError}</div>}
              {cameraNotice && <div className="alert">{cameraNotice}</div>}

              {cameraActive ? (
                <div style={{ display: "grid", gap: 8 }}>
                  <video
                    ref={videoRef}
                    muted
                    playsInline
                    style={{
                      width: "100%",
                      maxHeight: 260,
                      borderRadius: 8,
                      background: "#0f172a",
                      objectFit: "cover",
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={stopCamera}
                  >
                    Stop Camera
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void startCameraScanner()}
                >
                  Open Camera Barcode Scanner
                </button>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void lookupVehicleByCode(scanInput);
                }}
                style={{ display: "grid", gap: 10 }}
              >
                <div className="field">
                  <label htmlFor="modal-barcode-input">
                    Barcode, VIN, or Stock Number (USB Scanner / Manual)
                  </label>
                  <input
                    id="modal-barcode-input"
                    className="input mono"
                    autoFocus
                    required
                    placeholder="e.g. SLA-4F2A91B0C3 or 1HGCM82633A004352"
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                  />
                </div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={lookupLoading || !scanInput.trim()}
                >
                  {lookupLoading ? "Searching..." : "Retrieve Vehicle Details"}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Full Vehicle Dossier & Printable Barcode Modal */}
      {dossier && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Vehicle barcode dossier"
        >
          <div className="modal" style={{ maxWidth: 740 }}>
            <div className="modal-header">
              <div>
                <h3 style={{ margin: 0 }}>
                  {dossier.vehicle.year} {dossier.vehicle.make} {dossier.vehicle.model}{" "}
                  {dossier.vehicle.trim}
                </h3>
                <div className="topbar-sub">
                  Matched by <strong>{dossier.matched_by.replace("_", " ")}</strong> ·{" "}
                  {dossier.vehicle.branch_name || branchById.get(dossier.vehicle.branch_id) || "—"}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setDossier(null)}
              >
                Close
              </button>
            </div>
            <div className="modal-body" style={{ display: "grid", gap: 16 }}>
              {/* Scannable Code 128B Barcode Card */}
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 16,
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 14,
                  borderRadius: 10,
                  border: "1px solid #d6d3c9",
                  background: "#faf9f5",
                }}
              >
                <div style={{ background: "#fff", padding: 8, borderRadius: 6 }}>
                  <BarcodeSvg value={dossier.vehicle.barcode} height={54} />
                </div>
                <div style={{ display: "grid", gap: 6, minWidth: 200 }}>
                  <div>
                    <span className={`badge ${statusTone(dossier.vehicle.status)}`}>
                      {dossier.vehicle.status}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: 12 }}>
                    Stock #: <strong>{dossier.vehicle.stock_number}</strong>
                  </div>
                  <div className="mono" style={{ fontSize: 12 }}>
                    VIN: <strong>{dossier.vehicle.vin}</strong>
                  </div>
                  <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => openVehicleEditor(dossier.vehicle)}
                    >
                      Edit Vehicle
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() =>
                        printVehicleBarcodeLabel({
                          barcode: dossier.vehicle.barcode,
                          title: `${dossier.vehicle.year} ${dossier.vehicle.make} ${dossier.vehicle.model} ${dossier.vehicle.trim}`.trim(),
                          stockNumber: dossier.vehicle.stock_number,
                          vin: dossier.vehicle.vin,
                          priceDisplay: formatMoney(
                            dossier.vehicle.asking_price,
                            dossier.vehicle.currency
                          ),
                          branchName:
                            dossier.vehicle.branch_name ||
                            branchById.get(dossier.vehicle.branch_id) ||
                            "",
                        })
                      }
                    >
                      Print Barcode Tag
                    </button>
                    {NEXT_STATUS[dossier.vehicle.status] && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          void handleTransition(
                            dossier.vehicle.id,
                            NEXT_STATUS[dossier.vehicle.status]!,
                            dossier.vehicle.barcode
                          )
                        }
                      >
                        Move to {NEXT_STATUS[dossier.vehicle.status]}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Financial & Spec Grid */}
              <div className="form-grid">
                <div className="panel" style={{ padding: 12 }}>
                  <div className="topbar-sub">Pricing ({dossier.vehicle.currency})</div>
                  <div style={{ display: "grid", gap: 4, marginTop: 6, fontSize: 13 }}>
                    <div>
                      Purchase:{" "}
                      <strong className="mono">
                        {formatMoney(dossier.vehicle.purchase_price, dossier.vehicle.currency)}
                      </strong>
                    </div>
                    <div>
                      Landed Cost:{" "}
                      <strong className="mono">
                        {formatMoney(dossier.vehicle.landed_cost, dossier.vehicle.currency)}
                      </strong>
                    </div>
                    <div>
                      Asking Price:{" "}
                      <strong className="mono" style={{ color: "#11241e" }}>
                        {formatMoney(dossier.vehicle.asking_price, dossier.vehicle.currency)}
                      </strong>
                    </div>
                  </div>
                </div>
                <div className="panel" style={{ padding: 12 }}>
                  <div className="topbar-sub">Vehicle Specifications</div>
                  <div style={{ display: "grid", gap: 4, marginTop: 6, fontSize: 13 }}>
                    <div>
                      Condition: <strong>{dossier.vehicle.condition.replaceAll("_", " ")}</strong>
                    </div>
                    <div>
                      Drivetrain:{" "}
                      <strong>
                        {dossier.vehicle.transmission} · {dossier.vehicle.fuel_type}
                      </strong>
                    </div>
                    <div>
                      Mileage / Colour:{" "}
                      <strong>
                        {dossier.vehicle.mileage.toLocaleString()} km ·{" "}
                        {dossier.vehicle.colour || "—"}
                      </strong>
                    </div>
                    <div>
                      Files:{" "}
                      <strong>
                        {dossier.images_count} photos · {dossier.documents_count} docs
                      </strong>
                    </div>
                  </div>
                </div>
              </div>


              <section className="panel" style={{ padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                  <div>
                    <strong>Vehicle Photo Gallery</strong>
                    <div className="topbar-sub">Private vehicle images stored against this car&apos;s record</div>
                  </div>
                  <label className="btn btn-primary btn-sm" style={{ cursor: photoUploadBusy ? "wait" : "pointer" }}>
                    {photoUploadBusy ? "Uploading..." : "Add Photos"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={photoUploadBusy}
                      onChange={(event) => {
                        void handleVehiclePhotoUpload(event.target.files);
                        event.currentTarget.value = "";
                      }}
                      style={{ display: "none" }}
                    />
                  </label>
                </div>
                {photoError && <div className="alert alert-error" style={{ marginTop: 10 }}>{photoError}</div>}
                {photosLoading ? (
                  <div className="topbar-sub" style={{ marginTop: 12 }}>Loading photos...</div>
                ) : vehiclePhotos.length ? (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 10, marginTop: 12 }}>
                    {vehiclePhotos.map((photo) => (
                      <div key={photo.id} className="panel" style={{ padding: 8, minWidth: 0 }}>
                        <a
                          href={photo.downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open ${photo.title}`}
                          style={{ display: "block" }}
                        >
                          <img
                            src={photo.downloadUrl}
                            alt={photo.title}
                            loading="lazy"
                            style={{ width: "100%", height: 118, objectFit: "cover", borderRadius: 8, border: "1px solid #d6d3c9" }}
                          />
                        </a>
                        <form
                          onSubmit={(event) => void handleVehiclePhotoMetadata(event, photo)}
                          style={{ display: "grid", gap: 6, marginTop: 8 }}
                        >
                          <label className="topbar-sub">
                            Caption
                            <input
                              className="input"
                              name="title"
                              aria-label={`Caption for ${photo.original_filename}`}
                              defaultValue={photo.title}
                              maxLength={200}
                              required
                            />
                          </label>
                          <label className="topbar-sub">
                            Gallery order
                            <input
                              className="input"
                              name="sort_order"
                              type="number"
                              min={0}
                              max={10000}
                              step={1}
                              defaultValue={photo.sort_order}
                              aria-label={`Gallery order for ${photo.original_filename}`}
                              required
                            />
                          </label>
                          <button
                            type="submit"
                            className="btn btn-secondary btn-sm"
                            disabled={photoMetadataSavingId === photo.id}
                          >
                            {photoMetadataSavingId === photo.id ? "Saving..." : "Save photo details"}
                          </button>
                        </form>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state" style={{ marginTop: 12 }}>No vehicle photos uploaded yet. Add clear exterior and interior photos to complete this record.</div>
                )}
                <div className="topbar-sub" style={{ marginTop: 10 }}>JPG, PNG or WebP · Maximum 15 MB per image</div>
              </section>

              <section className="panel" style={{ padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                  <div>
                    <strong>Vehicle Documents</strong>
                    <div className="topbar-sub">Private ownership, customs, registration, insurance and inspection files linked to this vehicle</div>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {[
                      { value: "vehicle_title", label: "Ownership / Registration" },
                      { value: "customs_duty", label: "Customs / Import" },
                      { value: "inspection_photo", label: "Inspection" },
                      { value: "other", label: "Other" },
                    ].map((item) => (
                      <label key={item.value} className="btn btn-secondary btn-sm" style={{ cursor: documentUploadBusy ? "wait" : "pointer" }}>
                        {documentUploadBusy ? "Uploading..." : `+ ${item.label}`}
                        <input
                          type="file"
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          multiple
                          disabled={documentUploadBusy}
                          onChange={(event) => {
                            void handleVehicleDocumentUpload(event.target.files, item.value);
                            event.currentTarget.value = "";
                          }}
                          style={{ display: "none" }}
                        />
                      </label>
                    ))}
                  </div>
                </div>
                {documentError && <div className="alert alert-error" style={{ marginTop: 10 }}>{documentError}</div>}
                {documentsLoading ? (
                  <div className="topbar-sub" style={{ marginTop: 12 }}>Loading documents...</div>
                ) : vehicleDocuments.length ? (
                  <div className="table-wrap" style={{ marginTop: 12 }}>
                    <table className="data-table">
                      <thead><tr><th>Document</th><th>Category</th><th>Uploaded</th><th>File</th></tr></thead>
                      <tbody>
                        {vehicleDocuments.map((document) => (
                          <tr key={document.id}>
                            <td>{document.title}</td>
                            <td>{document.category.replaceAll("_", " ")}</td>
                            <td className="mono">{document.uploaded_at ? new Date(document.uploaded_at).toLocaleDateString() : new Date(document.created_at).toLocaleDateString()}</td>
                            <td><a href={document.downloadUrl} target="_blank" rel="noreferrer">Open file</a></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="empty-state" style={{ marginTop: 12 }}>No supporting documents uploaded for this vehicle yet.</div>
                )}
                <div className="topbar-sub" style={{ marginTop: 10 }}>PDF, JPG, PNG or WebP · Maximum 15 MB per file</div>
              </section>

              {/* Inspection, Valuation & Sales Status */}
              <div className="form-grid">
                <div className="panel" style={{ padding: 12 }}>
                  <div className="topbar-sub">Latest Inspection</div>
                  {dossier.latest_inspection ? (
                    <div style={{ display: "grid", gap: 4, marginTop: 6, fontSize: 13 }}>
                      <div>
                        Status:{" "}
                        <span className={`badge ${statusTone(dossier.latest_inspection.status)}`}>
                          {dossier.latest_inspection.status}
                        </span>
                      </div>
                      <div>
                        Condition: <strong>{dossier.latest_inspection.overall_condition}</strong> (
                        {dossier.latest_inspection.odometer_reading.toLocaleString()} km)
                      </div>
                      <div>
                        Est. Repairs:{" "}
                        <strong className="mono">
                          {formatMoney(
                            dossier.latest_inspection.recommended_repairs_cost,
                            dossier.vehicle.currency
                          )}
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <div className="topbar-sub" style={{ marginTop: 6 }}>
                      No inspection recorded yet.
                    </div>
                  )}
                </div>

                <div className="panel" style={{ padding: 12 }}>
                  <div className="topbar-sub">Valuation &amp; Sales Status</div>
                  <div style={{ display: "grid", gap: 4, marginTop: 6, fontSize: 13 }}>
                    {dossier.latest_valuation ? (
                      <div>
                        Recommended Asking:{" "}
                        <strong className="mono">
                          {formatMoney(
                            dossier.latest_valuation.recommended_asking_price,
                            dossier.vehicle.currency
                          )}
                        </strong>{" "}
                        ({dossier.latest_valuation.status})
                      </div>
                    ) : (
                      <div className="topbar-sub">No valuation on file.</div>
                    )}
                    {dossier.active_reservation && (
                      <div>
                        Reserved:{" "}
                        <strong className="mono">
                          {dossier.active_reservation.reference_number}
                        </strong>{" "}
                        — {dossier.active_reservation.customer_name}
                      </div>
                    )}
                    {dossier.sales_order && (
                      <div>
                        Sales Order:{" "}
                        <strong className="mono">{dossier.sales_order.order_number}</strong> (
                        {dossier.sales_order.status}) — {dossier.sales_order.customer_name}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Recent Movements */}
              {dossier.recent_movements.length > 0 && (
                <div>
                  <div className="topbar-sub" style={{ marginBottom: 6 }}>
                    Recent Stock History
                  </div>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Type</th>
                          <th>Transition</th>
                          <th>Notes</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dossier.recent_movements.map((mv) => (
                          <tr key={mv.id}>
                            <td style={{ textTransform: "capitalize" }}>
                              {mv.movement_type.replaceAll("_", " ")}
                            </td>
                            <td className="mono" style={{ fontSize: 12 }}>
                              {mv.from_status ? `${mv.from_status} → ${mv.to_status}` : mv.to_status}
                            </td>
                            <td>{mv.notes || "—"}</td>
                            <td className="mono" style={{ fontSize: 12 }}>
                              {new Date(mv.created_at).toISOString().slice(0, 10)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {editVehicle && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit vehicle record">
          <form className="modal" onSubmit={handleUpdateVehicle}>
            <div className="modal-header">
              <h3>Edit Vehicle · {editVehicle.stock_number}</h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditVehicle(null)}>Close</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                {([
                  ["stock_number", "Stock Number"], ["barcode", "Barcode"], ["vin", "VIN / Chassis"],
                  ["engine_number", "Engine Number"], ["make", "Make"], ["model", "Model"], ["trim", "Trim / Variant"],
                  ["year", "Model Year"], ["mileage", "Mileage (km)"], ["colour", "Exterior Colour"],
                  ["purchase_price", "Purchase Price (NGN)"], ["landed_cost", "Landed Cost (NGN)"], ["asking_price", "Asking Price (NGN)"],
                ] as Array<[string, string]>).map(([key, label]) => (
                  <div className="field" key={key}>
                    <label htmlFor={`edit-${key}`}>{label}</label>
                    <input
                      id={`edit-${key}`}
                      className="input"
                      type={key === "year" || key === "mileage" ? "number" : "text"}
                      min={key === "year" ? 1950 : key === "mileage" || key.includes("price") ? 0 : undefined}
                      step={key.includes("price") ? "0.01" : undefined}
                      required={["stock_number", "vin", "make", "model", "year"].includes(key)}
                      value={editForm[key] || ""}
                      onChange={(event) => setEditForm((current) => ({ ...current, [key]: event.target.value }))}
                    />
                  </div>
                ))}
                <div className="field">
                  <label htmlFor="edit-branch">Branch</label>
                  <select id="edit-branch" className="select" value={editForm.branch || ""} onChange={(event) => setEditForm((current) => ({ ...current, branch: event.target.value }))}>
                    {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name} ({branch.code})</option>)}
                  </select>
                </div>
                {([
                  ["condition", "Condition", [["brand_new", "Brand New"], ["foreign_used", "Foreign Used"], ["nigerian_used", "Nigerian Used"]]],
                  ["transmission", "Transmission", [["automatic", "Automatic"], ["manual", "Manual"], ["cvt", "CVT"], ["dct", "Dual-Clutch"], ["other", "Other"]]],
                  ["fuel_type", "Fuel Type", [["petrol", "Petrol"], ["diesel", "Diesel"], ["hybrid", "Hybrid"], ["electric", "Electric"], ["cng", "CNG"], ["other", "Other"]]],
                ] as Array<[string, string, Array<[string, string]>]>).map(([key, label, options]) => (
                  <div className="field" key={String(key)}>
                    <label htmlFor={`edit-${key}`}>{String(label)}</label>
                    <select id={`edit-${key}`} className="select" value={editForm[String(key)] || ""} onChange={(event) => setEditForm((current) => ({ ...current, [String(key)]: event.target.value }))}>
                      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                    </select>
                  </div>
                ))}
                <div className="field" style={{ gridColumn: "1 / -1" }}>
                  <label htmlFor="edit-description">Description / Notes</label>
                  <textarea id="edit-description" className="input" rows={3} value={editForm.description || ""} onChange={(event) => setEditForm((current) => ({ ...current, description: event.target.value }))} />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setEditVehicle(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={editSaving}>{editSaving ? "Saving..." : "Save Changes"}</button>
            </div>
          </form>
        </div>
      )}

      {/* Register Draft Vehicle Modal */}
      {showModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Register vehicle"
        >
          <form className="modal" onSubmit={handleCreateVehicle}>
            <div className="modal-header">
              <h3>Register Draft Vehicle</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowModal(false)}
              >
                Close
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label htmlFor="veh-branch">Branch</label>
                  <select
                    id="veh-branch"
                    className="select"
                    required
                    value={form.branch}
                    onChange={(e) => setForm({ ...form, branch: e.target.value })}
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="veh-stock">Stock Number</label>
                  <input
                    id="veh-stock"
                    className="input mono"
                    required
                    placeholder="SL-2026-005"
                    value={form.stock_number}
                    onChange={(e) => setForm({ ...form, stock_number: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="veh-barcode">Barcode (optional — auto-generated)</label>
                  <input
                    id="veh-barcode"
                    className="input mono"
                    placeholder="Leave blank to auto-generate SLA-..."
                    value={form.barcode}
                    onChange={(e) => setForm({ ...form, barcode: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="veh-vin">VIN / Chassis Number</label>
                  <input
                    id="veh-vin"
                    className="input mono"
                    required
                    placeholder="1HGCM82633A004352"
                    value={form.vin}
                    onChange={(e) => setForm({ ...form, vin: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="veh-year">Model Year</label>
                  <input
                    id="veh-year"
                    type="number"
                    className="input"
                    required
                    value={form.year}
                    onChange={(e) => setForm({ ...form, year: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="veh-make">Make</label>
                  <input
                    id="veh-make"
                    className="input"
                    required
                    placeholder="Toyota"
                    value={form.make}
                    onChange={(e) => setForm({ ...form, make: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="veh-model">Model</label>
                  <input
                    id="veh-model"
                    className="input"
                    required
                    placeholder="Camry"
                    value={form.model}
                    onChange={(e) => setForm({ ...form, model: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="veh-trim">Trim / Variant</label>
                  <input id="veh-trim" className="input" value={form.trim} onChange={(e) => setForm({ ...form, trim: e.target.value })} placeholder="LE, XLE, Sport..." />
                </div>
                <div className="field">
                  <label htmlFor="veh-engine">Engine Number</label>
                  <input id="veh-engine" className="input mono" value={form.engine_number} onChange={(e) => setForm({ ...form, engine_number: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="veh-mileage">Mileage (km)</label>
                  <input id="veh-mileage" type="number" min="0" className="input" value={form.mileage} onChange={(e) => setForm({ ...form, mileage: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="veh-colour">Exterior Colour</label>
                  <input id="veh-colour" className="input" value={form.colour} onChange={(e) => setForm({ ...form, colour: e.target.value })} />
                </div>
                <div className="field">
                  <label htmlFor="veh-condition">Vehicle Condition</label>
                  <select id="veh-condition" className="select" value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}>
                    <option value="brand_new">Brand New</option>
                    <option value="foreign_used">Foreign Used (Tokunbo)</option>
                    <option value="nigerian_used">Nigerian Used</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="veh-transmission">Transmission</label>
                  <select id="veh-transmission" className="select" value={form.transmission} onChange={(e) => setForm({ ...form, transmission: e.target.value })}>
                    <option value="automatic">Automatic</option>
                    <option value="manual">Manual</option>
                    <option value="cvt">CVT</option>
                    <option value="dct">Dual-Clutch</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="veh-fuel">Fuel Type</label>
                  <select id="veh-fuel" className="select" value={form.fuel_type} onChange={(e) => setForm({ ...form, fuel_type: e.target.value })}>
                    <option value="petrol">Petrol</option>
                    <option value="diesel">Diesel</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="electric">Electric</option>
                    <option value="cng">CNG</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="veh-purchase">Purchase Price (NGN)</label>
                  <input id="veh-purchase" type="number" min="0" step="0.01" className="input mono" value={form.purchase_price} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} />
                </div>
                <div className="field" style={{ gridColumn: "1 / -1" }}>
                  <label htmlFor="veh-description">Vehicle Description / Notes</label>
                  <textarea id="veh-description" className="input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Condition notes, accessories, known defects, and other details..." />
                </div>
                <div className="field">
                  <label htmlFor="veh-landed">Landed Cost (NGN)</label>
                  <input
                    id="veh-landed"
                    className="input mono"
                    value={form.landed_cost}
                    onChange={(e) => setForm({ ...form, landed_cost: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="veh-asking">Asking Price (NGN)</label>
                  <input
                    id="veh-asking"
                    className="input mono"
                    value={form.asking_price}
                    onChange={(e) => setForm({ ...form, asking_price: e.target.value })}
                  />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowModal(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Vehicle
              </button>
            </div>
          </form>
        </div>
      )}

      {customsVehicle && (
        <CustomsModal
          vehicle={customsVehicle}
          onClose={() => setCustomsVehicle(null)}
        />
      )}
    </AppShell>
  );
}
