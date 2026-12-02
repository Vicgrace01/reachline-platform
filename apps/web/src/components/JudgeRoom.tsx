"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, CircleAlert, RefreshCw, RotateCcw, ShieldCheck, ShoppingBasket, Store, Users } from "lucide-react";
import { Brand } from "@/components/Brand";
import { PhotoEvidencePanel } from "@/components/PhotoEvidencePanel";
import { api, DEMO_LAUNCH_ID } from "@/lib/api";
import type { AuditEvent, MarketOutlets, Partner, Readiness, RetailerRequest, Workspace } from "@/lib/types";

type JudgeRole = "MANUFACTURER" | "RETAILER" | "DISTRIBUTOR" | "FIELD";
const roleApi: Record<JudgeRole, string> = { MANUFACTURER: "RTM_MANAGER", RETAILER: "RETAILER", DISTRIBUTOR: "DISTRIBUTOR", FIELD: "FIELD_CONTRIBUTOR" };
const states: Record<string, string> = { IN_STOCK: "#21865b", OUT_OF_STOCK: "#c65c47", UNKNOWN: "#8e958c", STALE: "#d99b30", UNVERIFIED: "#8e7db7" };
const shell: CSSProperties = { width: "min(1320px,calc(100% - 36px))", margin: "0 auto" };
const panel: CSSProperties = { background: "#fffef9", border: "1px solid #dfe3d8", borderRadius: 16, padding: 18, boxShadow: "0 8px 28px rgba(24,45,31,.045)" };
const field: CSSProperties = { width: "100%", minWidth: 0, boxSizing: "border-box", border: "1px solid #d6ddd3", background: "#fff", borderRadius: 9, padding: "11px 12px", color: "#1b3023", fontSize: 13 };
const primary: CSSProperties = { border: 0, borderRadius: 9, padding: "11px 14px", background: "#1c5138", color: "#fff", fontWeight: 700, cursor: "pointer", fontSize: 12 };
const quiet: CSSProperties = { border: "1px solid #d6ddd3", borderRadius: 9, padding: "9px 11px", background: "#fffef9", color: "#244231", fontWeight: 700, cursor: "pointer", fontSize: 11 };
const muted: CSSProperties = { color: "#68766a", fontSize: 12, lineHeight: 1.5 };

function Panel({ title, eyebrow, children, action }: { title: string; eyebrow: string; children: ReactNode; action?: ReactNode }) {
  return <section style={panel}><div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 14 }}><div><div style={{ color: "#738174", letterSpacing: ".12em", fontSize: 9, fontWeight: 800 }}>{eyebrow}</div><h2 style={{ margin: "5px 0 0", fontSize: 17, letterSpacing: "-.03em" }}>{title}</h2></div>{action}</div>{children}</section>;
}
function Tag({ children, color = "#52665a" }: { children: ReactNode; color?: string }) {
  return <span style={{ background: color + "15", color, border: "1px solid " + color + "30", borderRadius: 99, padding: "5px 9px", fontSize: 9, fontWeight: 800, letterSpacing: ".04em", whiteSpace: "nowrap" }}>{children}</span>;
}

export function JudgeRoom() {
  const [role, setRole] = useState<JudgeRole>("MANUFACTURER");
  const [actor, setActor] = useState("Judge 1");
  const [marketId, setMarketId] = useState("market-a");
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [marketData, setMarketData] = useState<MarketOutlets | null>(null);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [requests, setRequests] = useState<RetailerRequest[]>([]);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [selectedOutlet, setSelectedOutlet] = useState("outlet-a-24");
  const [quantity, setQuantity] = useState("4");
  const [stockStatus, setStockStatus] = useState<"IN_STOCK" | "OUT_OF_STOCK" | "UNKNOWN">("IN_STOCK");
  const [stockQuantity, setStockQuantity] = useState("12");
  const [selectedRequests, setSelectedRequests] = useState<string[]>([]);
  const [individualCost, setIndividualCost] = useState("2500");
  const [pooledCost, setPooledCost] = useState("5000");
  const [pool, setPool] = useState<Awaited<ReturnType<typeof api.poolPreview>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("Choose a role and perform an action. Changes are shared with other judges using this demo.");

  const refresh = useCallback(async (chosenMarket: string) => {
    try {
      const [w, m, r, p, q, a] = await Promise.all([
        api.workspace(DEMO_LAUNCH_ID), api.outlets(DEMO_LAUNCH_ID, chosenMarket), api.readiness(DEMO_LAUNCH_ID, chosenMarket),
        api.partners(DEMO_LAUNCH_ID), api.requests(DEMO_LAUNCH_ID), api.audit(DEMO_LAUNCH_ID),
      ]);
      setWorkspace(w); setMarketData(m); setReadiness(r); setPartners(p.partners); setRequests(q.requests); setAudit(a.events);
      setSelectedOutlet((current) => m.outlets.some((o) => o.id === current) ? current : (m.outlets[0]?.id || ""));
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not refresh the shared demo."); }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("join") === "field") setRole("FIELD");
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    refresh(marketId).finally(() => { if (active) setLoading(false); });
    const timer = window.setInterval(() => { if (active) void refresh(marketId); }, 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [marketId, refresh]);

  const outlets = marketData?.outlets ?? [];
  const marketRequests = requests.filter((r) => r.market_id === marketId);
  const newRequests = marketRequests.filter((r) => r.status === "NEW");
  const selectedNew = newRequests.filter((r) => selectedRequests.includes(r.id));
  const selectedOutletData = outlets.find((o) => o.id === selectedOutlet);
  const assignedPartner = partners.find((p) => p.market_id === marketId);
  const counts = useMemo(() => outlets.reduce<Record<string, number>>((acc, o) => { acc[o.state] = (acc[o.state] || 0) + 1; return acc; }, {}), [outlets]);
  const statusColor = readiness?.status === "READY" ? "#21865b" : readiness?.status === "HOLD" ? "#c65c47" : "#b47a24";

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : "The action could not be completed."); }
    finally { setBusy(false); }
  }
  async function submitOrder() {
    const amount = Number(quantity);
    if (!selectedOutlet || !Number.isFinite(amount) || amount < 1) { setError("Choose an outlet and enter a valid quantity."); return; }
    await run(async () => {
      await api.createRequest({ launch_id: DEMO_LAUNCH_ID, market_id: marketId, outlet_id: selectedOutlet, quantity: amount, note: "Judge-submitted replenishment request in shared demo.", actor_id: actor.trim() || "Judge" });
      setMessage("Retailer request submitted. It is now visible in the distributor fulfilment queue."); await refresh(marketId);
    });
  }
  async function updateRequest(item: RetailerRequest, status: "ACCEPTED" | "REJECTED" | "ALLOCATED" | "DISPATCHED" | "DELIVERED") {
    await run(async () => {
      await api.updateRequest(item.id, { status, actor_id: actor.trim() || "Judge", actor_role: roleApi[role], reason: role + " participant advanced this shared demo request to " + status + "." });
      setMessage(item.outlet_name + " request moved to " + status + ". Other participants will see the update on refresh."); await refresh(marketId);
    });
  }
  async function submitStock() {
    const amount = stockStatus === "IN_STOCK" ? Number(stockQuantity) : stockStatus === "OUT_OF_STOCK" ? 0 : null;
    if (stockStatus === "IN_STOCK" && (!Number.isFinite(amount) || (amount ?? 0) <= 0)) { setError("Enter a quantity greater than zero."); return; }
    await run(async () => {
      await api.addStock({ launch_id: DEMO_LAUNCH_ID, outlet_id: selectedOutlet, quantity: amount, status: stockStatus, evidence_type: role === "RETAILER" ? "RETAILER_SELF_REPORTED" : "FIELD_VERIFIED", actor_id: actor.trim() || "Judge", reason: "Judge demo observation. Simulated online stock check; no camera or GPS evidence captured." });
      setMessage("Stock observation recorded and market readiness recalculated. This submission is labelled as a simulation."); await refresh(marketId);
    });
  }
  async function calculatePool() {
    if (selectedNew.length < 2) { setError("Select at least two NEW requests from this market."); return; }
    await run(async () => {
      const result = await api.poolPreview({ launch_id: DEMO_LAUNCH_ID, request_ids: selectedNew.map((r) => r.id), individual_delivery_cost_per_drop: Number(individualCost), pooled_route_total_cost: Number(pooledCost), actor_id: actor.trim() || "Judge" });
      setPool(result); setMessage("Pooling preview calculated from live demo requests and the cost assumptions entered.");
    });
  }
  async function approve() {
    if (!readiness || readiness.status !== "READY") return;
    await run(async () => { await api.releaseActivation(DEMO_LAUNCH_ID, marketId, actor.trim() || "Judge"); setMessage("Manager approval recorded in the shared audit history."); await refresh(marketId); });
  }
  async function resetDemo() {
    if (!window.confirm("Reset the shared demo for every judge? This removes all current in-memory changes.")) return;
    await run(async () => { await api.reset(); setSelectedRequests([]); setPool(null); setMessage("Shared demo reset to its original synthetic scenario."); await refresh(marketId); });
  }
  function toggleRequest(id: string) { setSelectedRequests((current) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id]); setPool(null); }

  return <main style={{ minHeight: "100vh", background: "#f2f1e8", color: "#17291f", fontFamily: "Arial,sans-serif" }}>
    <header style={{ background: "#122b20", color: "#f7f5e9", borderBottom: "1px solid #31533d" }}>
      <div style={{ ...shell, minHeight: 68, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap", padding: "10px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}><Link href="/" style={{ color: "inherit", textDecoration: "none" }}><Brand dark /></Link><span style={{ color: "#9daf9d", fontSize: 9, letterSpacing: ".12em" }}>INTERACTIVE JUDGE ROOM</span></div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}><Tag color="#8cc7a1">SHARED SYNTHETIC DEMO</Tag><button onClick={() => void refresh(marketId)} style={{ ...quiet, display: "inline-flex", alignItems: "center", gap: 6 }}><RefreshCw size={13}/> Refresh</button><Link href="/demo" style={{ color: "#e8eee5", fontSize: 11 }}>Guided walkthrough</Link></div>
      </div>
    </header>
    <div style={{ ...shell, padding: "26px 0 48px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 16, alignItems: "end", marginBottom: 18 }}>
        <div><div style={{ color: "#6b7a6d", letterSpacing: ".15em", fontSize: 9, fontWeight: 800 }}>REACHLINE / PARTICIPANT EXPERIENCE</div><h1 style={{ fontSize: "clamp(29px,4vw,46px)", letterSpacing: "-.055em", lineHeight: 1.02, margin: "9px 0" }}>Take part in the coverage mission.</h1><p style={{ ...muted, maxWidth: 700, margin: 0 }}>Switch between manufacturer, retailer, distributor and field roles. Submit replenishment demand, move fulfilment forward, record stock observations and review the market decision. All judges share the same demo state.</p></div>
        <div style={{ ...panel, padding: 15 }}><div style={{ color: "#738174", fontSize: 9, fontWeight: 800, letterSpacing: ".12em" }}>YOUR DEMO IDENTITY</div><div style={{ display: "grid", gap: 8, marginTop: 8 }}><input aria-label="Judge display name" style={field} value={actor} onChange={(e) => setActor(e.target.value)} placeholder="Your display name"/><select aria-label="Choose your role" style={field} value={role} onChange={(e) => setRole(e.target.value as JudgeRole)}><option value="MANUFACTURER">Manufacturer / RTM manager</option><option value="RETAILER">Retailer</option><option value="DISTRIBUTOR">Distributor</option><option value="FIELD">Field representative</option></select></div></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 10, marginBottom: 14 }}>
        {[{ label: "TARGET OUTLETS", value: readiness?.target_outlet_count ?? "—", detail: "Current synthetic market", icon: Store }, { label: "VERIFIED IN STOCK", value: readiness?.verified_in_stock_count ?? "—", detail: "Fresh qualifying observations", icon: CheckCircle2 }, { label: "CONFIRMED UNAVAILABLE", value: readiness?.verified_out_of_stock_count ?? "—", detail: "Separate from unknown", icon: CircleAlert }, { label: "EVIDENCE COVERAGE", value: (readiness?.evidence_coverage_percent ?? 0).toFixed(1) + "%", detail: "Fresh field-verified checks", icon: ShieldCheck }].map((item) => { const Icon = item.icon; return <div key={item.label} style={{ ...panel, padding: 14 }}><div style={{ display: "flex", justifyContent: "space-between", color: "#718071", fontSize: 8, letterSpacing: ".1em", fontWeight: 800 }}><span>{item.label}</span><Icon size={15}/></div><div style={{ fontSize: 29, fontWeight: 800, letterSpacing: "-.05em", marginTop: 7 }}>{item.value}</div><div style={{ ...muted, fontSize: 10 }}>{item.detail}</div></div>; })}
      </div>
      {error && <div role="alert" style={{ background: "#fff0ed", border: "1px solid #ecc1b8", color: "#983f31", borderRadius: 10, padding: 11, marginBottom: 12, fontSize: 12 }}>{error}<button onClick={() => setError("")} style={{ float: "right", border: 0, background: "transparent", color: "inherit", cursor: "pointer" }}>Dismiss</button></div>}
      <div role="status" style={{ background: "#e6f0e6", border: "1px solid #c6ddc9", color: "#28583b", borderRadius: 10, padding: 11, marginBottom: 14, fontSize: 12 }}>{message}</div>
      <PhotoEvidencePanel role={role} marketId={marketId} outletId={selectedOutlet} actorId={actor} onChange={() => void refresh(marketId)} />
      {loading && !workspace ? <div style={panel}>Connecting to the shared Reachline API…</div> : <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(310px,1fr))", gap: 14, alignItems: "start" }}>
          <Panel title="Market & outlet intelligence" eyebrow="SELECT A MARKET / INSPECT OUTLETS" action={<Tag color={readiness?.status === "READY" ? "#21865b" : readiness?.status === "HOLD" ? "#c65c47" : "#b47a24"}>{readiness?.status ?? "LOADING"}</Tag>}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}><select aria-label="Select market" style={{ ...field, flex: "1 1 190px" }} value={marketId} onChange={(e) => { setMarketId(e.target.value); setPool(null); }}><option value="market-a">Demo Cluster A</option><option value="market-b">Demo Cluster B</option><option value="market-c">Demo Cluster C</option></select><Tag color="#7d6c42">Gino 50g</Tag></div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 10 }}>{Object.entries(counts).map(([state, count]) => <span key={state} style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#657266", fontSize: 9 }}><i style={{ width: 7, height: 7, borderRadius: 20, background: states[state] || "#8e958c" }}/>{state.replaceAll("_", " ")} <b>{count}</b></span>)}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(10,minmax(0,1fr))", gap: 6, padding: 10, background: "#f0f2eb", borderRadius: 11 }}>{outlets.map((o, i) => <button key={o.id} title={o.name + " · " + o.state} aria-label={"Select " + o.name + ", " + o.state} onClick={() => setSelectedOutlet(o.id)} style={{ aspectRatio: "1", borderRadius: 8, border: selectedOutlet === o.id ? "3px solid #172d21" : "2px solid #fff", background: states[o.state] || "#8e958c", color: "#fff", fontWeight: 800, cursor: "pointer", boxShadow: selectedOutlet === o.id ? "0 0 0 2px #d8a23c" : "none", fontSize: 9 }}>{i + 1}</button>)}</div>
            <p style={{ ...muted, fontSize: 10, marginBottom: 0, marginTop: 9 }}>This is an outlet selector grid, not a surveyed geographic map. Selected outlet: <b>{selectedOutletData?.name || "None"}</b>. {selectedOutletData?.reason}</p>
          </Panel>

          <div style={{ display: "grid", gap: 14 }}>
            {role === "RETAILER" && <Panel title="Request replenishment" eyebrow="RETAILER / CREATE A SHARED REQUEST"><p style={muted}>Choose an outlet in the panel beside this one, enter the quantity and submit. Your request will appear in the distributor queue.</p><label style={{ display: "block", fontSize: 10, fontWeight: 700, margin: "10px 0 5px" }}>Quantity (cartons)</label><input style={field} type="number" min="1" max="500" value={quantity} onChange={(e) => setQuantity(e.target.value)}/><button disabled={busy} onClick={() => void submitOrder()} style={{ ...primary, width: "100%", marginTop: 10, opacity: busy ? .55 : 1 }}><ShoppingBasket size={14} style={{ verticalAlign: "middle", marginRight: 6 }}/>Submit replenishment request</button></Panel>}

            {role === "FIELD" && <Panel title="Submit stock observation" eyebrow="FIELD / OUTLET CHECK"><p style={muted}>Record the observed stock state for the selected outlet. The API recalculates market readiness.</p><label style={{ display: "block", fontSize: 10, fontWeight: 700, margin: "10px 0 5px" }}>Observed state</label><select style={field} value={stockStatus} onChange={(e) => setStockStatus(e.target.value as typeof stockStatus)}><option value="IN_STOCK">In stock</option><option value="OUT_OF_STOCK">Out of stock</option><option value="UNKNOWN">Unable to confirm</option></select>{stockStatus === "IN_STOCK" && <><label style={{ display: "block", fontSize: 10, fontWeight: 700, margin: "10px 0 5px" }}>Quantity observed</label><input style={field} type="number" min="1" value={stockQuantity} onChange={(e) => setStockQuantity(e.target.value)}/></>}<button disabled={busy} onClick={() => void submitStock()} style={{ ...primary, width: "100%", marginTop: 10 }}>Submit demo stock observation</button><p style={{ ...muted, fontSize: 10, marginBottom: 0 }}>This is a simulated online observation. Camera capture, GPS validation and anti-fraud checks are not yet implemented.</p></Panel>}

            {role === "RETAILER" && <Panel title="Retailer stock check-in" eyebrow="RETAILER / SELF-REPORTED"><p style={muted}>A retailer can separately report whether the SKU is available. Self-reported evidence is not counted as field verification.</p><select style={field} value={stockStatus} onChange={(e) => setStockStatus(e.target.value as typeof stockStatus)}><option value="IN_STOCK">In stock</option><option value="OUT_OF_STOCK">Out of stock</option><option value="UNKNOWN">Unable to confirm</option></select>{stockStatus === "IN_STOCK" && <input style={{ ...field, marginTop: 8 }} type="number" min="1" value={stockQuantity} onChange={(e) => setStockQuantity(e.target.value)}/>}<button disabled={busy} onClick={() => void submitStock()} style={{ ...quiet, width: "100%", marginTop: 9 }}>Submit retailer stock check-in</button></Panel>}

            {(role === "DISTRIBUTOR" || role === "MANUFACTURER" || role === "RETAILER") && <Panel title={role === "RETAILER" ? "My order and receipt queue" : "Fulfilment queue"} eyebrow="DISTRIBUTOR / ADVANCE ORDER STATUS" action={<Tag>{marketRequests.length + " requests"}</Tag>}><div style={{ display: "grid", gap: 8, maxHeight: 420, overflow: "auto" }}>{marketRequests.length ? marketRequests.map((item) => <div key={item.id} style={{ border: "1px solid #e2e6de", borderRadius: 10, padding: 10 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b style={{ fontSize: 11 }}>{item.outlet_name}</b><Tag color={item.status === "DELIVERED" ? "#21865b" : item.status === "REJECTED" ? "#c65c47" : "#8a762e"}>{item.status}</Tag></div><div style={{ ...muted, fontSize: 10, margin: "4px 0 8px" }}>{item.quantity} cartons · {item.partner_name || "Assigned demo partner"}</div><div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{item.status === "NEW" && role === "DISTRIBUTOR" && <><button disabled={busy} style={quiet} onClick={() => void updateRequest(item, "ACCEPTED")}>Accept</button><button disabled={busy} style={{ ...quiet, color: "#a54a39" }} onClick={() => void updateRequest(item, "REJECTED")}>Reject</button></>}{item.status === "ACCEPTED" && role === "DISTRIBUTOR" && <button disabled={busy} style={primary} onClick={() => void updateRequest(item, "ALLOCATED")}>Allocate stock</button>}{item.status === "ALLOCATED" && role === "DISTRIBUTOR" && <button disabled={busy} style={primary} onClick={() => void updateRequest(item, "DISPATCHED")}>Mark dispatched</button>}{item.status === "DISPATCHED" && (role === "RETAILER" || role === "DISTRIBUTOR") && <button disabled={busy} style={primary} onClick={() => void updateRequest(item, "DELIVERED")}>Confirm delivery</button>}{item.status === "NEW" && role === "MANUFACTURER" && <span style={{ ...muted, fontSize: 10 }}>Awaiting distributor acceptance</span>}{item.status === "DELIVERED" && <span style={{ color: "#21865b", fontSize: 10, fontWeight: 700 }}>Delivery status recorded</span>}</div></div>) : <span style={muted}>No requests yet. Switch to Retailer to create one.</span>}</div></Panel>}

            {role === "MANUFACTURER" && <>
              <Panel title="Demand pooling preview" eyebrow="MANUFACTURER / COMPARE SERVICING COSTS"><p style={muted}>Select at least two NEW requests in this market. This previews economics; it does not dispatch a vehicle.</p><div style={{ display: "grid", gap: 6, margin: "10px 0" }}>{newRequests.map((item) => <label key={item.id} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 10, padding: 7, background: "#f4f5ef", borderRadius: 7 }}><input type="checkbox" checked={selectedRequests.includes(item.id)} onChange={() => { setSelectedRequests((current) => current.includes(item.id) ? current.filter((x) => x !== item.id) : [...current, item.id]); setPool(null); }}/><span style={{ flex: 1 }}>{item.outlet_name} · {item.quantity} cartons</span></label>)}{!newRequests.length && <span style={muted}>Create retailer requests to make them available for pooling.</span>}</div><div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 7 }}><label style={{ fontSize: 9, fontWeight: 700 }}>Individual drop<input style={{ ...field, marginTop: 4 }} type="number" min="0" value={individualCost} onChange={(e) => setIndividualCost(e.target.value)}/></label><label style={{ fontSize: 9, fontWeight: 700 }}>Pooled route total<input style={{ ...field, marginTop: 4 }} type="number" min="0" value={pooledCost} onChange={(e) => setPooledCost(e.target.value)}/></label></div><button disabled={busy || selectedNew.length < 2} onClick={() => void calculatePool()} style={{ ...primary, width: "100%", marginTop: 10, opacity: busy || selectedNew.length < 2 ? .5 : 1 }}>Calculate pooling economics</button>{pool && <div style={{ marginTop: 10, background: "#e8f1e8", padding: 11, borderRadius: 9 }}><div style={{ color: "#41644b", fontSize: 8, fontWeight: 800 }}>SYNTHETIC ASSUMPTION RESULT</div><div style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{pool.estimated_saving.toLocaleString("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 })}</div><div style={{ ...muted, fontSize: 10 }}>{pool.outlet_count} outlets · {pool.total_quantity} cartons · {pool.estimated_saving_percent ?? 0}% estimated difference</div><div style={{ ...muted, fontSize: 9, marginTop: 4 }}>{pool.assumption_label}</div></div>}</Panel>
              <Panel title="Readiness & manager approval" eyebrow="HUMAN CONTROL / AUDITED ACTION"><div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}><b style={{ fontSize: 12 }}>Current market status</b><Tag color={statusColor}>{readiness?.status || "LOADING"}</Tag></div><p style={muted}>{readiness?.explanation || "Waiting for readiness calculation."}</p>{readiness?.blockers.map((x) => <div key={x} style={{ color: "#a04a39", fontSize: 10, margin: "4px 0" }}>• {x}</div>)}{readiness?.warnings.map((x) => <div key={x} style={{ color: "#8a6a2a", fontSize: 10, margin: "4px 0" }}>• {x}</div>)}<button disabled={busy || readiness?.status !== "READY"} onClick={() => void approve()} style={{ ...primary, width: "100%", marginTop: 8, opacity: busy || readiness?.status !== "READY" ? .5 : 1 }}><BadgeCheck size={14} style={{ verticalAlign: "middle", marginRight: 6 }}/>Approve activation</button><p style={{ ...muted, fontSize: 9, marginBottom: 0 }}>The backend enforces READY before releasing activation. This is a demo manager action.</p></Panel>
            </>}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(250px,1fr))", gap: 14, marginTop: 14 }}>
          <Panel title="Current partner assignment" eyebrow="SYNTHETIC MARKET MAPPING">{assignedPartner ? <><b style={{ fontSize: 14 }}>{assignedPartner.name}</b><div style={muted}>{assignedPartner.available_stock_qty.toLocaleString()} units reported · capacity {assignedPartner.delivery_capacity_outlets} outlets</div><div style={{ ...muted, marginTop: 6 }}>Acceptance {assignedPartner.acceptance_rate_percent == null ? "No history" : assignedPartner.acceptance_rate_percent + "%"} · Delivery completion {assignedPartner.delivery_completion_rate_percent == null ? "No history" : assignedPartner.delivery_completion_rate_percent + "%"}</div></> : <p style={muted}>No assigned demo partner for this market.</p>}<p style={{ ...muted, fontSize: 9, marginBottom: 0 }}>A partner is preassigned in this prototype. Automated multi-partner ranking is not implemented.</p></Panel>
          <Panel title="Shared audit history" eyebrow="RECENT PARTICIPANT ACTIONS" action={<Tag>{audit.length} events</Tag>}><div style={{ display: "grid", gap: 7, maxHeight: 210, overflow: "auto" }}>{audit.slice(-8).reverse().map((event: AuditEvent) => <div key={event.id} style={{ paddingBottom: 7, borderBottom: "1px solid #e9ece5" }}><b style={{ fontSize: 10 }}>{event.event_type.replaceAll("_", " ")}</b><div style={{ ...muted, fontSize: 9 }}>{event.actor_id} · {event.actor_role} · {new Date(event.occurred_at).toLocaleTimeString()}</div></div>)}{!audit.length && <span style={muted}>No audit events yet.</span>}</div></Panel>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "15px 1px 0" }}><div style={{ display: "flex", alignItems: "center", gap: 6, ...muted, fontSize: 9 }}><Users size={13}/> Shared in-memory state · Auto-refresh 5s · Role selection is not authentication</div>{role === "MANUFACTURER" && <button disabled={busy} onClick={() => void resetDemo()} style={{ ...quiet, color: "#a44e3d" }}><RotateCcw size={12} style={{ verticalAlign: "middle", marginRight: 5 }}/>Reset shared demo for everyone</button>}</div>
      </>}
    </div>
    <footer style={{ background: "#122b20", color: "#9daf9d", padding: "14px 0", fontSize: 9 }}><div style={{ ...shell, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}><span>REACHLINE · ADAPTIVE COVERAGE ORCHESTRATION</span><span>{workspace?.data_label || "SYNTHETIC DEMO DATA"}</span></div></footer>
  </main>;
}
