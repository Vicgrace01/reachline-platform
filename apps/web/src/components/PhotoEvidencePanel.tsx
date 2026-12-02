"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ChangeEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Camera, CheckCircle2, Clock3, ImagePlus, QrCode, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { api, DEMO_LAUNCH_ID } from "@/lib/api";
import type { PhotoEvidence, UserRole } from "@/lib/types";

type Props = {
  role: UserRole;
  marketId: string;
  outletId: string;
  actorId: string;
  onChange: () => void;
};

const card: CSSProperties = { background: "#fffef9", border: "1px solid #dfe3d8", borderRadius: 16, padding: 18, boxShadow: "0 8px 28px rgba(24,45,31,.045)" };
const field: CSSProperties = { width: "100%", boxSizing: "border-box", border: "1px solid #d6ddd3", background: "#fff", borderRadius: 9, padding: "10px 11px", color: "#1b3023", fontSize: 12 };
const button: CSSProperties = { border: 0, borderRadius: 9, padding: "10px 12px", background: "#1c5138", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 11 };
const quiet: CSSProperties = { border: "1px solid #d6ddd3", borderRadius: 9, padding: "9px 11px", background: "#fff", color: "#244231", fontWeight: 700, cursor: "pointer", fontSize: 10 };
const muted: CSSProperties = { color: "#68766a", fontSize: 11, lineHeight: 1.5 };

function statusColor(status: string) {
  return status === "APPROVED" ? "#21865b" : status === "REJECTED" ? "#b34d3d" : "#9a7527";
}

function compressPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const maxEdge = 900;
        const scale = Math.min(1, maxEdge / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Could not prepare the photo for upload.");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let data = canvas.toDataURL("image/jpeg", 0.62);
        if (data.length > 900_000) data = canvas.toDataURL("image/jpeg", 0.45);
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

export function PhotoEvidencePanel({ role, marketId, outletId, actorId, onChange }: Props) {
  const [items, setItems] = useState<PhotoEvidence[]>([]);
  const [preview, setPreview] = useState("");
  const [fileName, setFileName] = useState("");
  const [observedUnits, setObservedUnits] = useState("1");
  const [busyId, setBusyId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [joinUrl, setJoinUrl] = useState("");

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
    setJoinUrl(`${window.location.origin}/judges?join=field`);
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const pending = useMemo(() => items.filter((item) => item.status === "PENDING_REVIEW"), [items]);

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose a photo from your camera or gallery.");
      return;
    }
    try {
      const data = await compressPhoto(file);
      setPreview(data);
      setFileName(file.name || "Camera photo");
      setError("");
      setNotice("Photo ready. Check the outlet selection before submitting.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Photo preparation failed.");
    }
  }

  async function submitPhoto() {
    if (!preview || !outletId) {
      setError("Select an outlet and take a photo first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.submitPhotoEvidence({
        launch_id: DEMO_LAUNCH_ID,
        outlet_id: outletId,
        actor_id: actorId.trim() || "Judge field contributor",
        image_data_url: preview,
      });
      setPreview("");
      setFileName("");
      setNotice("Photo submitted to the shared Reachline evidence queue. Manufacturer reviewers can now see it.");
      await refresh();
      onChange();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Photo submission failed.");
    } finally {
      setBusy(false);
    }
  }

  async function review(item: PhotoEvidence, decision: "APPROVE" | "REJECT") {
    if (decision === "APPROVE" && (!Number.isFinite(Number(observedUnits)) || Number(observedUnits) < 1)) {
      setError("Enter the number of visible sachets / units before approving.");
      return;
    }
    setBusyId(item.id);
    setError("");
    try {
      await api.reviewPhotoEvidence(item.id, {
        decision,
        actor_id: actorId.trim() || "Judge manufacturer reviewer",
        actor_role: "RTM_MANAGER",
        reason: decision === "APPROVE" ? "Photo visually reviewed by the judge-demo manufacturer reviewer." : "Photo rejected during judge-demo review.",
        stock_status: "IN_STOCK",
        quantity: Number(observedUnits),
      });
      setNotice(decision === "APPROVE" ? "Photo approved. A manager-reviewed stock observation has been added to market readiness." : "Photo rejected. It has not changed market availability.");
      await refresh();
      onChange();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Photo review failed.");
    } finally {
      setBusyId("");
    }
  }

  return <section style={{ ...card, marginTop: 15 }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 13 }}>
      <div>
        <div style={{ color: "#738174", letterSpacing: ".12em", fontSize: 9, fontWeight: 800 }}>LIVE PHOTO / SHELF EVIDENCE</div>
        <h2 style={{ margin: "5px 0 0", fontSize: 19, letterSpacing: "-.03em" }}>Bring the product into the decision.</h2>
        <p style={{ ...muted, margin: "5px 0 0" }}>A phone photo is uploaded to the shared backend, displayed here and reviewed by a manager.</p>
      </div>
      <span style={{ borderRadius: 99, background: "#edf3ed", color: "#356347", padding: "6px 9px", fontSize: 9, fontWeight: 800 }}>SHARED LIVE DEMO</span>
    </div>

    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))", gap: 14, alignItems: "start" }}>
      <div style={{ background: "#f2f4ee", borderRadius: 12, padding: 14 }}>
        {role === "MANUFACTURER" ? <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 7 }}><QrCode size={17}/><b style={{ fontSize: 12 }}>Invite a judge with their phone</b></div>
          <p style={muted}>Scan this QR code on a phone. It opens the same shared Judge Room in field-contributor mode.</p>
          <div style={{ display: "flex", justifyContent: "center", background: "#fff", borderRadius: 10, padding: 12, margin: "10px auto", width: "fit-content" }}>
            {joinUrl && <QRCodeSVG value={joinUrl} size={176} level="M" includeMargin/>}
          </div>
          <p style={{ ...muted, textAlign: "center", overflowWrap: "anywhere", fontSize: 9 }}>{joinUrl}</p>
        </> : <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}><Camera size={18}/><b style={{ fontSize: 12 }}>Take a real shelf photograph</b></div>
          <p style={muted}>Photograph Gino Tomato Mix Classic 50g at the selected outlet. Include the shelf or shop context—not just a sachet against a blank background.</p>
          <label style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, border: "1px dashed #8fa795", borderRadius: 10, padding: "14px 10px", background: "#fff", cursor: "pointer", fontSize: 12, fontWeight: 800, color: "#24553a" }}>
            <Camera size={17}/> Open phone camera / choose photo
            <input type="file" accept="image/*" capture="environment" onChange={(event) => void onFile(event)} style={{ display: "none" }}/>
          </label>
          {preview && <div style={{ marginTop: 10 }}>
            <img src={preview} alt="Selected product shelf evidence preview" style={{ width: "100%", maxHeight: 270, objectFit: "contain", background: "#fff", borderRadius: 9 }}/>
            <p style={{ ...muted, margin: "6px 0" }}>{fileName} · compressed for upload</p>
            <button disabled={busy} onClick={() => void submitPhoto()} style={{ ...button, width: "100%", opacity: busy ? .6 : 1 }}><ImagePlus size={14} style={{ verticalAlign: "middle", marginRight: 6 }}/>Submit photo evidence</button>
          </div>}
          <p style={{ ...muted, fontSize: 9, marginBottom: 0, marginTop: 9 }}>The server records submission time and the selected outlet. Browser camera metadata and GPS are not independently authenticated.</p>
        </>}
      </div>

      <div>
        {role === "MANUFACTURER" && <>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}><b style={{ fontSize: 12 }}>Evidence awaiting your review</b><span style={{ borderRadius: 99, background: pending.length ? "#fff3d7" : "#edf3ed", color: pending.length ? "#966c1e" : "#356347", padding: "5px 8px", fontSize: 10, fontWeight: 800 }}>{pending.length} pending</span></div>
          <label style={{ display: "block", color: "#536456", fontSize: 10, fontWeight: 700, marginBottom: 5 }}>Visible sachets / units on shelf (for approval)</label>
          <input type="number" min="1" value={observedUnits} onChange={(event) => setObservedUnits(event.target.value)} style={field}/>
        </>}
        <div style={{ display: "grid", gap: 10, maxHeight: 480, overflowY: "auto", paddingRight: 2, marginTop: role === "MANUFACTURER" ? 10 : 0 }}>
          {items.length === 0 && <div style={{ border: "1px dashed #d5ddd1", borderRadius: 10, padding: 18, textAlign: "center" }}><Camera size={23} color="#809181"/><p style={muted}>No judge-submitted photos yet. Scan the QR code and submit the first shelf image.</p></div>}
          {items.map((item) => <article key={item.id} style={{ display: "grid", gridTemplateColumns: "minmax(92px,120px) minmax(0,1fr)", gap: 10, padding: 9, border: "1px solid #e2e7de", borderRadius: 11, background: "#fff" }}>
            <img src={item.image_data_url} alt="Submitted shelf evidence" style={{ width: "100%", height: 112, objectFit: "cover", borderRadius: 7, background: "#f2f4ee" }}/>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}><b style={{ fontSize: 11, overflowWrap: "anywhere" }}>{item.outlet_name}</b><span style={{ color: statusColor(item.status), fontSize: 8, fontWeight: 900 }}>{item.status.replaceAll("_", " ")}</span></div>
              <div style={{ ...muted, fontSize: 9, marginTop: 4 }}>{item.actor_id} · {new Date(item.submitted_at).toLocaleString("en-NG", { dateStyle: "short", timeStyle: "short" })}</div>
              {item.review_reason && <p style={{ ...muted, fontSize: 9, margin: "5px 0" }}>{item.review_reason}</p>}
              {role === "MANUFACTURER" && item.status === "PENDING_REVIEW" && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                <button disabled={busyId === item.id} onClick={() => void review(item, "APPROVE")} style={{ ...button, padding: "7px 9px", fontSize: 9, opacity: busyId === item.id ? .6 : 1 }}><CheckCircle2 size={12} style={{ verticalAlign: "middle", marginRight: 4 }}/>Approve as in stock</button>
                <button disabled={busyId === item.id} onClick={() => void review(item, "REJECT")} style={{ ...quiet, padding: "7px 9px", color: "#a54a39" }}><XCircle size={12} style={{ verticalAlign: "middle", marginRight: 4 }}/>Reject</button>
              </div>}
              {item.stock_observation_id && <div style={{ ...muted, fontSize: 9, marginTop: 6 }}><ShieldCheck size={11} style={{ verticalAlign: "middle", marginRight: 3 }}/>Readiness observation created</div>}
            </div>
          </article>)}
        </div>
      </div>
    </div>

    {(error || notice) && <div role="status" style={{ marginTop: 11, padding: 9, borderRadius: 8, background: error ? "#fff0ed" : "#e8f1e8", color: error ? "#983f31" : "#28583b", fontSize: 10 }}>{error || notice}</div>}
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", marginTop: 12, borderTop: "1px solid #e7eae3", paddingTop: 10 }}>
      <span style={{ ...muted, fontSize: 9 }}><Clock3 size={11} style={{ verticalAlign: "middle", marginRight: 4 }}/>Shared evidence refreshes every 5 seconds · Stored in demo memory</span>
      <button onClick={() => void refresh()} style={quiet}><RefreshCw size={11} style={{ verticalAlign: "middle", marginRight: 4 }}/>Refresh photos</button>
    </div>
  </section>;
}
