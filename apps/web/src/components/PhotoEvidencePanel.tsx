"use client";

import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type CSSProperties } from "react";
import { Camera, CheckCircle2, Clock3, ImagePlus, Maximize2, PackageCheck, RefreshCw, ShieldCheck, X, XCircle } from "lucide-react";
import { api, DEMO_LAUNCH_ID } from "@/lib/api";
import type { PhotoEvidence, RetailerRequest, UserRole } from "@/lib/types";

type Props = {
  role: UserRole;
  marketId: string;
  outletId: string;
  actorId: string;
  onChange: () => void;
  deliveredRequests?: RetailerRequest[];
  requireDeliveredOrder?: boolean;
};

const card: CSSProperties = { background: "#fffef9", border: "1px solid #dfe3d8", borderRadius: 16, padding: 18, boxShadow: "0 8px 28px rgba(24,45,31,.045)" };
const field: CSSProperties = { width: "100%", boxSizing: "border-box", border: "1px solid #d6ddd3", background: "#fff", borderRadius: 9, padding: "10px 11px", color: "#1b3023", fontSize: 12 };
const button: CSSProperties = { border: 0, borderRadius: 9, padding: "10px 13px", background: "#1c5138", color: "#fff", fontWeight: 800, cursor: "pointer", fontSize: 11 };
const quiet: CSSProperties = { border: "1px solid #d6ddd3", borderRadius: 9, padding: "9px 11px", background: "#fff", color: "#244231", fontWeight: 700, cursor: "pointer", fontSize: 10 };
const muted: CSSProperties = { color: "#68766a", fontSize: 11, lineHeight: 1.5 };

function statusColor(status: string) {
  return status === "APPROVED" ? "#21865b" : status === "REJECTED" ? "#b34d3d" : "#9a7527";
}

function stamp(value: string) {
  return new Date(value).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" });
}

function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const maxEdge = 1600;
        const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Could not prepare the photo for upload.");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let data = canvas.toDataURL("image/jpeg", 0.72);
        if (data.length > 900_000) data = canvas.toDataURL("image/jpeg", 0.55);
        if (data.length > 900_000) throw new Error("Photo is still too large. Take a closer, well-lit picture and retry.");
        resolve(data);
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("The selected image could not be opened."));
    };
    image.src = objectUrl;
  });
}

export function PhotoEvidencePanel({ role, marketId, outletId, actorId, onChange, deliveredRequests = [], requireDeliveredOrder = false }: Props) {
  const [items, setItems] = useState<PhotoEvidence[]>([]);
  const [preview, setPreview] = useState("");
  const [fileName, setFileName] = useState("");
  const [requestId, setRequestId] = useState("");
  const [observedUnits, setObservedUnits] = useState("1");
  const [selectedPhotoId, setSelectedPhotoId] = useState("");
  const [inspectedPhotoId, setInspectedPhotoId] = useState("");
  const [zoomedPhoto, setZoomedPhoto] = useState<PhotoEvidence | null>(null);
  const [busyId, setBusyId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const isManager = role === "MANUFACTURER" || role === "ANALYST";
  const deliveredForOutlet = useMemo(
    () => deliveredRequests.filter((item) => item.outlet_id === outletId && item.status === "DELIVERED"),
    [deliveredRequests, outletId],
  );
  const selectedOrder = deliveredForOutlet.find((item) => item.id === requestId) ?? deliveredForOutlet[0] ?? null;
  const pending = useMemo(() => items.filter((item) => item.status === "PENDING_REVIEW"), [items]);
  const activeItem = items.find((item) => item.id === selectedPhotoId) ?? pending[0] ?? items[0] ?? null;

  const refresh = useCallback(async () => {
    try {
      const response = await api.photoEvidence(DEMO_LAUNCH_ID);
      setItems(response.items);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load photo evidence.");
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (deliveredForOutlet.length && !deliveredForOutlet.some((item) => item.id === requestId)) setRequestId(deliveredForOutlet[0].id);
    if (!deliveredForOutlet.length && requestId) setRequestId("");
  }, [deliveredForOutlet, requestId]);

  useEffect(() => {
    if (items.length && !items.some((item) => item.id === selectedPhotoId)) setSelectedPhotoId((pending[0] ?? items[0]).id);
  }, [items, pending, selectedPhotoId]);

  useEffect(() => {
    if (!zoomedPhoto) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setZoomedPhoto(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [zoomedPhoto]);

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("Choose a photo from your camera or gallery."); return; }
    try {
      setPreview(await compressPhoto(file));
      setFileName(file.name || "Camera photo");
      setError("");
      setNotice("Photo preview ready. Confirm the outlet and delivered order before submitting.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Photo preparation failed.");
    }
  }

  async function submitPhoto() {
    if (!preview || !outletId) { setError("Select an outlet and take a photo first."); return; }
    if (requireDeliveredOrder && !selectedOrder) { setError("Confirm receipt of a delivered order before submitting shelf evidence."); return; }
    setBusy(true);
    setError("");
    try {
      const result = await api.submitPhotoEvidence({
        launch_id: DEMO_LAUNCH_ID,
        outlet_id: outletId,
        actor_id: actorId.trim() || "Retailer photo contributor",
        image_data_url: preview,
        retailer_request_id: requireDeliveredOrder ? selectedOrder?.id : undefined,
      });
      setPreview("");
      setFileName("");
      setSelectedPhotoId(result.id);
      setNotice("Shelf photo submitted. It is now visible in the manufacturer's evidence review queue.");
      await refresh();
      onChange();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Photo submission failed.");
    } finally {
      setBusy(false);
    }
  }

  async function review(item: PhotoEvidence, decision: "APPROVE" | "REJECT") {
    if (inspectedPhotoId !== item.id) { setError("Open and inspect the full-size photograph before making a review decision."); return; }
    if (decision === "APPROVE" && (!Number.isFinite(Number(observedUnits)) || Number(observedUnits) < 1)) {
      setError("Enter the number of visible sachets / units before approving.");
      return;
    }
    setBusyId(item.id);
    setError("");
    try {
      await api.reviewPhotoEvidence(item.id, {
        decision,
        actor_id: actorId.trim() || "Manufacturer reviewer",
        actor_role: "RTM_MANAGER",
        reason: decision === "APPROVE" ? "Shelf photograph opened at full size and visually reviewed by the manufacturer manager." : "Shelf photograph reviewed and rejected by the manufacturer manager.",
        stock_status: "IN_STOCK",
        quantity: Number(observedUnits),
      });
      setNotice(decision === "APPROVE" ? "Photo approved. A manager-reviewed stock observation has been added to market readiness." : "Photo rejected. It has not changed market availability.");
      setInspectedPhotoId("");
      await refresh();
      onChange();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Photo review failed.");
    } finally {
      setBusyId("");
    }
  }

  function openFullSize(item: PhotoEvidence) {
    setSelectedPhotoId(item.id);
    setInspectedPhotoId(item.id);
    setZoomedPhoto(item);
  }

  return <section style={{ ...card, marginTop: 15 }}>
    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 15 }}>
      <div>
        <div style={{ color: "#738174", letterSpacing: ".12em", fontSize: 9, fontWeight: 800 }}>PHOTO / SHELF EVIDENCE</div>
        <h2 style={{ margin: "5px 0 0", fontSize: 20, letterSpacing: "-.03em" }}>{isManager ? "Inspect the actual shelf evidence" : "Confirm what reached your shelf"}</h2>
        <p style={{ ...muted, margin: "5px 0 0", maxWidth: 720 }}>{isManager ? "Select a submission, inspect its full-size photograph and order context, then approve or reject it." : "Submit a real shelf photograph after delivery. The manufacturer receives the same image for review."}</p>
        <small style={{ ...muted, fontSize: 9 }}>Active market context: {marketId}</small>
      </div>
      <span style={{ borderRadius: 99, background: "#edf3ed", color: "#356347", padding: "6px 9px", fontSize: 9, fontWeight: 800 }}>SHARED DEMO EVIDENCE</span>
    </div>

    {isManager ? (
      <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 290px) minmax(0, 1fr)", gap: 15, alignItems: "start" }}>
        <aside style={{ border: "1px solid #e1e6de", borderRadius: 12, padding: 11, background: "#f7f8f3", maxHeight: 690, overflowY: "auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", marginBottom: 9 }}>
            <b style={{ fontSize: 12 }}>Evidence queue</b>
            <span style={{ borderRadius: 99, padding: "4px 7px", fontSize: 10, fontWeight: 800, color: pending.length ? "#966c1e" : "#356347", background: pending.length ? "#fff3d7" : "#e8f1e8" }}>{pending.length} pending</span>
          </div>
          <div style={{ padding: 10, marginBottom: 9, borderRadius: 9, background: "#fff", border: "1px solid #e1e6de" }}>
            <b style={{ display: "block", fontSize: 10 }}>Retailer submissions arrive here</b>
            <small style={{ ...muted, fontSize: 9 }}>Photos submitted from the signed-in retailer workspace after delivery confirmation appear in this review queue automatically.</small>
          </div>
          {items.length === 0 && <div style={{ padding: 22, textAlign: "center", color: "#718071" }}><Camera size={24}/><p style={muted}>No photos submitted yet. Retailer shelf photos will appear here.</p></div>}
          <div style={{ display: "grid", gap: 8 }}>
            {items.map((item) => <button key={item.id} onClick={() => { setSelectedPhotoId(item.id); setInspectedPhotoId(""); setError(""); }} style={{ display: "grid", gridTemplateColumns: "82px minmax(0, 1fr)", gap: 9, textAlign: "left", padding: 7, borderRadius: 10, border: selectedPhotoId === item.id ? "2px solid #1c5138" : "1px solid #dfe4dc", background: selectedPhotoId === item.id ? "#edf4ed" : "#fff", cursor: "pointer", color: "#1b3023" }}>
              <img src={item.image_data_url} alt={`Shelf evidence from ${item.outlet_name}`} style={{ width: 82, height: 74, borderRadius: 7, objectFit: "cover", background: "#e9ede6" }}/>
              <span style={{ minWidth: 0, display: "grid", alignContent: "center", gap: 4 }}><b style={{ fontSize: 10, lineHeight: 1.25, overflowWrap: "anywhere" }}>{item.outlet_name}</b><small style={{ ...muted, fontSize: 9 }}>{stamp(item.submitted_at)}</small><small style={{ color: statusColor(item.status), fontSize: 9, fontWeight: 900 }}>{item.status.replaceAll("_", " ")}</small></span>
            </button>)}
          </div>
        </aside>

        <div style={{ minWidth: 0, border: "1px solid #dfe4dc", borderRadius: 12, overflow: "hidden", background: "#fff" }}>
          {!activeItem ? <div style={{ minHeight: 300, display: "grid", placeContent: "center", textAlign: "center", padding: 24 }}><Camera size={30} color="#809181"/><b style={{ marginTop: 10 }}>No evidence to inspect</b><p style={muted}>Submit a photograph from the retailer or field view. It will appear here automatically.</p></div> : <>
            <div style={{ padding: "13px 15px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap", borderBottom: "1px solid #e7ebe4" }}>
              <div><div style={{ color: "#738174", fontSize: 9, fontWeight: 800, letterSpacing: ".12em" }}>SELECTED SUBMISSION</div><h3 style={{ margin: "4px 0 0", fontSize: 17 }}>{activeItem.outlet_name}</h3><p style={{ ...muted, margin: "3px 0 0" }}>{activeItem.market_id} · SKU {activeItem.sku_id}</p></div>
              <span style={{ color: statusColor(activeItem.status), fontWeight: 900, fontSize: 10 }}>{activeItem.status.replaceAll("_", " ")}</span>
            </div>
            <div style={{ position: "relative", background: "#18231c", minHeight: 260, display: "grid", placeItems: "center", padding: 12 }}>
              <img src={activeItem.image_data_url} alt={`Shelf photograph submitted for ${activeItem.outlet_name}`} style={{ display: "block", maxWidth: "100%", width: "100%", maxHeight: 560, objectFit: "contain", borderRadius: 6 }}/>
              <button onClick={() => openFullSize(activeItem)} style={{ position: "absolute", right: 22, bottom: 22, ...button, display: "inline-flex", alignItems: "center", gap: 7, boxShadow: "0 4px 18px #0008" }}><Maximize2 size={14}/> Open full-size inspection</button>
            </div>
            <div style={{ padding: 15 }}>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(145px,1fr))", gap: 10 }}>
                <div><small style={{ ...muted, fontSize: 9 }}>SUBMITTED BY</small><b style={{ display: "block", fontSize: 11, marginTop: 3 }}>{activeItem.actor_id}</b></div>
                <div><small style={{ ...muted, fontSize: 9 }}>SUBMISSION TIME</small><b style={{ display: "block", fontSize: 11, marginTop: 3 }}>{stamp(activeItem.submitted_at)}</b></div>
                <div><small style={{ ...muted, fontSize: 9 }}>LINKED RETAILER ORDER</small><b style={{ display: "block", fontSize: 11, marginTop: 3 }}>{activeItem.retailer_request_id || "Field / judge submission"}</b></div>
                <div><small style={{ ...muted, fontSize: 9 }}>OUTLET / MARKET</small><b style={{ display: "block", fontSize: 11, marginTop: 3 }}>{activeItem.outlet_id} · {activeItem.market_id}</b></div>
              </div>
              {activeItem.review_reason && <p style={{ ...muted, margin: "10px 0 0" }}>Review note: {activeItem.review_reason}</p>}
              {activeItem.status === "PENDING_REVIEW" ? <div style={{ borderTop: "1px solid #e7ebe4", paddingTop: 13, marginTop: 13 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <label style={{ display: "grid", gap: 4, color: "#536456", fontSize: 10, fontWeight: 800 }}>VISIBLE SELLABLE UNITS<input type="number" min="1" value={observedUnits} onChange={(event) => setObservedUnits(event.target.value)} style={{ ...field, width: 170 }}/></label>
                  <span style={{ ...muted, maxWidth: 300 }}>{inspectedPhotoId === activeItem.id ? "Full-size inspection opened. You can now record the review decision." : "Open the full-size photograph before enabling approval or rejection."}</span>
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 11, flexWrap: "wrap" }}>
                  <button disabled={busyId === activeItem.id || inspectedPhotoId !== activeItem.id} onClick={() => void review(activeItem, "APPROVE")} style={{ ...button, opacity: busyId === activeItem.id || inspectedPhotoId !== activeItem.id ? .45 : 1 }}><CheckCircle2 size={14} style={{ verticalAlign: "middle", marginRight: 5 }}/>Approve as in stock</button>
                  <button disabled={busyId === activeItem.id || inspectedPhotoId !== activeItem.id} onClick={() => void review(activeItem, "REJECT")} style={{ ...quiet, color: "#a54a39", opacity: busyId === activeItem.id || inspectedPhotoId !== activeItem.id ? .45 : 1 }}><XCircle size={14} style={{ verticalAlign: "middle", marginRight: 5 }}/>Reject evidence</button>
                </div>
              </div> : activeItem.stock_observation_id ? <div style={{ marginTop: 12, color: "#21865b", fontSize: 10, fontWeight: 800 }}><ShieldCheck size={13} style={{ verticalAlign: "middle", marginRight: 5 }}/>Stock observation recorded: {activeItem.stock_observation_id}</div> : null}
            </div>
          </>}
        </div>
      </div>
    ) : (
      <div style={{ display: "grid", gridTemplateColumns: "minmax(260px, .95fr) minmax(0, 1.05fr)", gap: 14, alignItems: "start" }}>
        <div style={{ background: "#f2f4ee", borderRadius: 12, padding: 15 }}>
          {role === "FIELD" && <><div style={{ display: "flex", alignItems: "center", gap: 8 }}><Camera size={17}/><b style={{ fontSize: 12 }}>Field contributor</b></div><p style={muted}>Capture an outlet shelf photo and submit it for manufacturer review.</p></>}
          {role === "RETAILER" && <><div style={{ display: "flex", alignItems: "center", gap: 8 }}><PackageCheck size={17}/><b style={{ fontSize: 12 }}>Delivered order confirmation</b></div><p style={muted}>Shelf evidence is enabled only after receipt has been confirmed for an order at this outlet.</p></>}
          {requireDeliveredOrder && deliveredForOutlet.length === 0 ? <div style={{ marginTop: 12, padding: 13, borderRadius: 10, border: "1px dashed #c5cec2", background: "#fff" }}><b style={{ fontSize: 11 }}>No delivered order yet</b><p style={{ ...muted, marginBottom: 0 }}>Go to My orders and confirm receipt. The shelf-photo camera becomes available here after delivery is recorded.</p></div> : <>
            {requireDeliveredOrder && <label style={{ display: "grid", gap: 5, fontSize: 10, fontWeight: 800, marginTop: 10, color: "#536456" }}>DELIVERED ORDER<select style={field} value={selectedOrder?.id ?? ""} onChange={(event) => setRequestId(event.target.value)}>{deliveredForOutlet.map((item) => <option key={item.id} value={item.id}>{item.id} · {item.quantity} cartons · {stamp(item.created_at)}</option>)}</select></label>}
            <div style={{ fontSize: 10, fontWeight: 800, color: "#536456", margin: "12px 0 6px" }}>SHELF PHOTOGRAPH</div>
            <label style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, border: "1px dashed #8fa795", borderRadius: 10, padding: "15px 10px", background: "#fff", cursor: "pointer", fontSize: 12, fontWeight: 800, color: "#24553a" }}>
              <Camera size={17}/> Open camera / choose photo
              <input type="file" accept="image/*" capture="environment" onChange={(event) => void onFile(event)} style={{ display: "none" }}/>
            </label>
            {preview && <div style={{ marginTop: 11 }}><img src={preview} alt="Shelf photo ready to submit" style={{ width: "100%", maxHeight: 340, objectFit: "contain", background: "#18231c", borderRadius: 9 }}/><p style={{ ...muted, margin: "6px 0 9px" }}>{fileName} · prepared for upload</p><button disabled={busy} onClick={() => void submitPhoto()} style={{ ...button, width: "100%", opacity: busy ? .55 : 1 }}><ImagePlus size={14} style={{ verticalAlign: "middle", marginRight: 6 }}/>Submit shelf evidence</button></div>}
          </>}
          <p style={{ ...muted, fontSize: 9, marginBottom: 0, marginTop: 10 }}>The server records submission time and selected outlet/order. GPS and original camera metadata are not independently validated.</p>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", marginBottom: 8 }}><b style={{ fontSize: 12 }}>Submitted shelf photographs</b><span style={{ ...muted, fontSize: 9 }}>{items.filter((item) => item.outlet_id === outletId).length} for this outlet</span></div>
          {items.filter((item) => item.outlet_id === outletId).length === 0 ? <div style={{ minHeight: 200, display: "grid", placeContent: "center", textAlign: "center", border: "1px dashed #d5ddd1", borderRadius: 10, padding: 18 }}><Camera size={23} color="#809181"/><p style={muted}>Submitted photos and review status will appear here.</p></div> : <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(125px,1fr))", gap: 9 }}>
            {items.filter((item) => item.outlet_id === outletId).map((item) => <button key={item.id} onClick={() => setZoomedPhoto(item)} style={{ border: "1px solid #dfe4dc", borderRadius: 10, background: "#fff", padding: 7, textAlign: "left", color: "#1b3023", cursor: "pointer" }}><img src={item.image_data_url} alt={`Submitted shelf image ${item.id}`} style={{ width: "100%", height: 100, objectFit: "cover", borderRadius: 7 }}/><span style={{ display: "block", color: statusColor(item.status), fontSize: 9, fontWeight: 900, marginTop: 6 }}>{item.status.replaceAll("_", " ")}</span><span style={{ display: "block", color: "#68766a", fontSize: 8, marginTop: 3 }}>{stamp(item.submitted_at)}</span></button>)}
          </div>}
        </div>
      </div>
    )}

    {(error || notice) && <div role="status" style={{ marginTop: 12, padding: 10, borderRadius: 8, background: error ? "#fff0ed" : "#e8f1e8", color: error ? "#983f31" : "#28583b", fontSize: 10 }}>{error || notice}</div>}
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", marginTop: 13, borderTop: "1px solid #e7eae3", paddingTop: 10, flexWrap: "wrap" }}><span style={{ ...muted, fontSize: 9 }}><Clock3 size={11} style={{ verticalAlign: "middle", marginRight: 4 }}/>Evidence queue refreshes every 5 seconds · Demo memory storage</span><button onClick={() => void refresh()} style={quiet}><RefreshCw size={11} style={{ verticalAlign: "middle", marginRight: 4 }}/>Refresh evidence</button></div>

    {zoomedPhoto && <div role="dialog" aria-modal="true" aria-label="Full-size shelf evidence inspection" onClick={() => setZoomedPhoto(null)} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(6,16,10,.94)", display: "grid", gridTemplateRows: "auto 1fr", padding: 14, boxSizing: "border-box" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: "#fff", gap: 10, padding: "4px 3px 12px" }}><div><b style={{ fontSize: 13 }}>{zoomedPhoto.outlet_name}</b><div style={{ color: "#bac8bb", fontSize: 10, marginTop: 3 }}>{zoomedPhoto.actor_id} · {stamp(zoomedPhoto.submitted_at)} · {zoomedPhoto.retailer_request_id || "Field submission"}</div></div><button onClick={(event) => { event.stopPropagation(); setZoomedPhoto(null); }} aria-label="Close full-size image" style={{ ...quiet, color: "#fff", background: "#26372c", borderColor: "#526356", display: "inline-flex", alignItems: "center", gap: 5 }}><X size={15}/> Close</button></div>
      <div style={{ minHeight: 0, display: "grid", placeItems: "center" }}><img src={zoomedPhoto.image_data_url} alt={`Full-size shelf photograph from ${zoomedPhoto.outlet_name}`} onClick={(event) => event.stopPropagation()} style={{ display: "block", maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}/></div>
    </div>}
  </section>;
}
