"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ArrowRight, BadgeCheck, Check, CheckCircle2, ChevronLeft, CirclePause, CirclePlay, Factory, Gauge, MapPinned, PackageCheck, Play, RefreshCw, Route, ShieldCheck, Store, Truck, Waypoints } from "lucide-react";
import { Brand } from "@/components/Brand";
import { api, DEMO_LAUNCH_ID, ReachlineApiError } from "@/lib/api";
import type { AuditEvent, NextWave, Readiness, Workspace } from "@/lib/types";

const sleep = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));
const steps = [
  { title: "Define the coverage mission", detail: "Gino Tomato Mix Classic 50g · Lagos retail coverage · 90 synthetic target outlets", icon: Factory },
  { title: "Expose the coverage gap", detail: "Cluster A starts below the configured availability threshold", icon: MapPinned },
  { title: "Refresh shelf evidence", detail: "Twelve new field observations are submitted to the API", icon: PackageCheck },
  { title: "Compare the coverage economics", detail: "Three retailer requests are evaluated for pooled delivery", icon: Route },
  { title: "Approve the market decision", detail: "A manager approves only after the readiness engine returns READY", icon: ShieldCheck },
];

export function DemoExperience() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [pool, setPool] = useState<Awaited<ReturnType<typeof api.poolPreview>> | null>(null);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [nextWave, setNextWave] = useState<NextWave | null>(null);
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [approved, setApproved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("Connect to the Reachline API to begin the guided product story.");
  const stopRef = useRef(false);
  const pauseRef = useRef(false);

  const refresh = useCallback(async () => {
    const [w, r, a, n] = await Promise.all([
      api.workspace(DEMO_LAUNCH_ID), api.readiness(DEMO_LAUNCH_ID, "market-a"), api.audit(DEMO_LAUNCH_ID), api.nextWave(DEMO_LAUNCH_ID, "market-a"),
    ]);
    setWorkspace(w); setReadiness(r); setAudit(a.events); setNextWave(n);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    refresh().then(() => { if (active) setError(""); }).catch((e) => { if (active) setError(e instanceof Error ? e.message : "API unavailable"); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; stopRef.current = true; };
  }, [refresh]);

  const wait = async (ms: number) => {
    const end = Date.now() + ms;
    while (Date.now() < end && !stopRef.current) {
      while (pauseRef.current && !stopRef.current) await sleep(150);
      await sleep(100);
    }
  };

  async function startStory() {
    if (playing) return;
    stopRef.current = false; pauseRef.current = false; setPaused(false); setPlaying(true); setError(""); setApproved(false); setPool(null); setStage(0);
    try {
      await api.reset();
      await refresh();
      setMessage("A manufacturer opens a Gino coverage mission. Reachline loads the target markets, outlet evidence and assigned distributor capacity.");
      await wait(1700); if (stopRef.current) return;
      setStage(1);
      setMessage("Cluster A is on HOLD. Only 11 of 30 outlets are currently verified in stock. The system shows the exact denominator, evidence age and configured 75% availability rule.");
      await wait(2500); if (stopRef.current) return;
      setStage(2);
      setMessage("A field update arrives. Twelve outlet stock checks are submitted through the real API. The Python readiness engine recalculates the decision; the UI does not invent the new status.");
      for (let i = 12; i <= 23; i += 1) {
        if (stopRef.current) return;
        while (pauseRef.current && !stopRef.current) await sleep(150);
        await api.addStock({ launch_id: DEMO_LAUNCH_ID, outlet_id: `outlet-a-${String(i).padStart(2, "0")}`, quantity: 10, status: "IN_STOCK", evidence_type: "FIELD_VERIFIED", actor_id: "demo-field-agent-01", reason: "Guided demo: fresh field verification submitted for the selected Gino SKU." });
      }
      const updated = await api.readiness(DEMO_LAUNCH_ID, "market-a");
      setReadiness(updated);
      await wait(1700); if (stopRef.current) return;
      setStage(3);
      setMessage("Three compatible retailer requests are evaluated together. The cost comparison uses explicit synthetic planning assumptions entered for this demonstration—not a supplier quotation.");
      const pooled = await api.poolPreview({ launch_id: DEMO_LAUNCH_ID, request_ids: ["req-a-001", "req-a-002", "req-a-003"], individual_delivery_cost_per_drop: 2500, pooled_route_total_cost: 5000 });
      setPool(pooled);
      await wait(2200); if (stopRef.current) return;
      setStage(4);
      const [freshAudit, wave] = await Promise.all([api.audit(DEMO_LAUNCH_ID), api.nextWave(DEMO_LAUNCH_ID, "market-a")]);
      setAudit(freshAudit.events); setNextWave(wave);
      setMessage(updated.status === "READY" ? "Cluster A now meets the configured readiness policy. The recommendation is ready for a human manager to approve. Activation is not released automatically." : `The market remains ${updated.status}. Reachline keeps the blockers visible and will not manufacture a READY outcome.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Guided demo failed.");
      setMessage("The guided story stopped because an API action failed. Review the error and reset the synthetic data before replaying.");
    } finally {
      setPlaying(false);
    }
  }

  async function approve() {
    if (!readiness || readiness.status !== "READY") return;
    try {
      await api.releaseActivation(DEMO_LAUNCH_ID, "market-a", "demo-brand-manager");
      setApproved(true);
      const freshAudit = await api.audit(DEMO_LAUNCH_ID);
      setAudit(freshAudit.events);
      setMessage("Activation has been released by the demo manager. The approval reason, policy version and input digest are recorded in the audit trail.");
    } catch (e) { setError(e instanceof Error ? e.message : "Approval failed."); }
  }

  async function resetStory() {
    stopRef.current = true; pauseRef.current = false; setPlaying(false); setPaused(false); setApproved(false); setPool(null); setStage(0);
    try { await api.reset(); await refresh(); setMessage("Synthetic operating records have been reset to the original state. Replay the guided story to see the evidence change the decision."); setError(""); }
    catch (e) { setError(e instanceof Error ? e.message : "Reset failed."); }
  }

  return (
    <main className="demo-page">
      <header className="demo-topbar"><div className="toolbar-row"><Link href="/" className="back-link"><ChevronLeft size={15} /> Back</Link><Brand /></div><div className="demo-top-actions"><span className="source-label">SYNTHETIC DEMO DATA</span><Link href="/login" className="button button--dark button--small">Enter workspace <ArrowRight size={14} /></Link></div></header>
      <div className="demo-layout">
        <section className="demo-stage">
          <div className="demo-stage-header"><div><div className="section-tag">GUIDED PRODUCT WALKTHROUGH</div><h1>From coverage gap to verified availability.</h1><p>Gino Tomato Mix Classic 50g · Lagos expansion scenario · API-backed demonstration</p></div><span className="status-pill status-HOLD">{readiness?.status?.replaceAll("_", " ") ?? "LOADING"}</span></div>
          {error && <div className="error-banner" style={{ margin: "0 20px 14px" }}>{error}</div>}
          <div className="demo-map-area">
            <div className="demo-map-header"><span>MARKET INTELLIGENCE / CLUSTER A</span><span>OUTLET NETWORK · SYNTHETIC</span></div>
            <svg className="demo-map-svg" viewBox="0 0 680 270" aria-label="Illustrative map with outlet coverage" role="img">
              <path className="road" d="M-20 38C72 75 114 20 205 59S355 32 430 78 561 33 700 58M-20 210C92 165 167 235 256 177S400 235 485 178 578 227 700 180M80 -10C117 55 77 136 138 280M315 -10C280 71 343 141 313 280M544 -10C493 66 548 171 512 280M-20 126C108 106 190 152 280 127S464 105 700 139" />
              <path className="area" d="M170 53L260 35 356 72 412 147 345 223 235 206 155 140Z" />
              <path className="route" d="M70 185C146 126 193 123 251 83S362 93 414 142 515 158 605 80" />
              {Array.from({ length: 30 }).map((_, i) => { const x = 140 + ((i * 47) % 425); const y = 55 + ((i * 31) % 155); const inStock = i < (readiness?.verified_in_stock_count ?? 11); const state = inStock ? "#65b27b" : (i < 23 ? "#e85b3b" : "#9a9f91"); return <circle key={i} cx={x} cy={y} r={i % 5 === 0 ? 5 : 3.8} fill={state} stroke="#f2f0e5" strokeWidth="1.4" />; })}
              <g transform="translate(34 180)"><rect width="104" height="47" rx="7" fill="#102c1e" stroke="#50745b"/><text x="12" y="18" fill="#f0c254" fontSize="9" fontWeight="700">DISTRIBUTOR</text><text x="12" y="33" fill="#d6e2d4" fontSize="9">Stock + capacity</text></g>
              <g transform="translate(454 34)"><rect width="150" height="48" rx="7" fill="#102c1e" stroke="#50745b"/><text x="12" y="18" fill="#f0c254" fontSize="9" fontWeight="700">TARGET OUTLETS</text><text x="12" y="34" fill="#d6e2d4" fontSize="12" fontWeight="700">30 · Cluster A</text></g>
            </svg>
            <div className="demo-map-foot"><span>Cluster A · Illustrative geography and outlets</span><span>Green: confirmed in stock · Red: confirmed unavailable · Grey: unknown</span></div>
          </div>
          <div className="demo-stat-strip">
            <div className="demo-stat"><strong>{readiness?.verified_in_stock_count ?? "—"}</strong><span>Verified in stock</span></div>
            <div className="demo-stat"><strong>{readiness?.verified_out_of_stock_count ?? "—"}</strong><span>Confirmed unavailable</span></div>
            <div className="demo-stat"><strong>{readiness?.unknown_count ?? "—"}</strong><span>Unknown / stale</span></div>
            <div className="demo-stat"><strong>{readiness?.availability_percent == null ? "—" : `${readiness.availability_percent}%`}</strong><span>Availability of valid checks</span></div>
          </div>
          <div className="demo-stage-bottom"><div className="callout callout--green" style={{ flex: 1 }}><CheckCircle2 size={16} /><span>{message}</span></div></div>
          <div className="panel-body" style={{ paddingTop: 0 }}>
            <div className="toolbar-row" style={{ justifyContent: "space-between" }}><div className="toolbar-row"><button className="button-primary button-small" onClick={startStory} disabled={playing || loading}><Play size={13} /> {playing ? "Story running…" : "Play guided story"}</button>{playing && <button className="button-quiet button-small" onClick={() => { const next = !pauseRef.current; pauseRef.current = next; setPaused(next); }}>{paused ? <><CirclePlay size={13} /> Resume</> : <><CirclePause size={13} /> Pause</>}</button>}<button className="button-quiet button-small" onClick={resetStory}><RefreshCw size={13} /> Reset demo</button></div><span className="form-help">One play action · Evidence updates are sent to the API</span></div>
          </div>
        </section>
        <aside className="demo-side">
          <div className="section-tag">THE COVERAGE MISSION</div><h3>What Reachline is doing</h3><p>A guided story of the actual workflow: market diagnosis, evidence refresh, demand pooling and human-controlled approval.</p>
          <div className="demo-timeline">
            {steps.map(({ title, detail, icon: Icon }, i) => <div key={title} className={`demo-timeline-item ${stage === i ? "active" : ""} ${stage > i ? "done" : ""}`}><div className="demo-timeline-index">{stage > i ? <Check size={14} /> : <Icon size={13} />}</div><div><b>{title}</b><small>{detail}</small></div></div>)}
          </div>
          <div className="demo-narration"><b>Live decision logic</b><br />Readiness is calculated by deterministic backend rules. Missing or stale evidence is not counted as a stock-out. A manager—not an AI agent—approves activation.</div>
          {pool && <div className="pool-result"><div className="section-kicker" style={{ color: "#efc04f" }}>DEMAND POOL PREVIEW</div><div className="pool-big">₦{pool.estimated_saving.toLocaleString("en-NG")}</div><p>Illustrative cost difference across {pool.outlet_count} requests and {pool.total_quantity} cartons. Uses entered synthetic assumptions, not a supplier quote.</p><div className="pool-result-grid"><div><b>{pool.individual_drops}</b><small>Individual drops</small></div><div><b>{pool.pooled_drops}</b><small>Pooled drop</small></div><div><b>{pool.estimated_saving_percent ?? 0}%</b><small>Difference</small></div></div></div>}
          {stage === 4 && !approved && <div className="demo-approval"><b>Human approval required</b><p>Cluster A is {readiness?.status}. Activation can only be released when the backend returns READY.</p><button className="button button--orange" onClick={approve} disabled={readiness?.status !== "READY"}>Approve activation release <ArrowRight size={14} /></button></div>}
          {approved && <div className="callout callout--green" style={{ marginTop: 14 }}><BadgeCheck size={16} /> Activation released and recorded in the audit trail.</div>}
          {nextWave && <div className="divider" />}
          {nextWave && <div><div className="section-tag">NEXT-WAVE INTELLIGENCE</div><b style={{ display: "block", fontSize: 12, marginTop: 8 }}>{nextWave.decision.replaceAll("_", " ")}</b><p style={{ fontSize: 9, color: "#7d8478", lineHeight: 1.55 }}>{nextWave.explanation}</p></div>}
          <div className="divider" />
          <div className="toolbar-row" style={{ justifyContent: "space-between" }}><span style={{ fontSize: 9, color: "#7d8478" }}>Audit events recorded</span><b style={{ fontFamily: "var(--font-head)", fontSize: 18 }}>{audit.length}</b></div>
          <div className="form-help">The scenario is fully synthetic. It demonstrates product behaviour, not GBfoods operating results.</div>
        </aside>
      </div>
    </main>
  );
}
