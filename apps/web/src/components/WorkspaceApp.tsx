"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Boxes, Check, CheckCircle2, ChevronDown, CircleAlert,
  ClipboardCheck, Clock3, CloudUpload, Factory, FileCheck2, FileSpreadsheet, Gauge,
  LayoutDashboard, LogOut, MapPinned, Menu, Package, PackageCheck, Plus, RefreshCw,
  Route, Search, ShieldCheck, ShoppingBasket, Store, Truck, Waypoints, X, Zap,
} from "lucide-react";
import { Brand } from "@/components/Brand";
import { PhotoEvidencePanel } from "@/components/PhotoEvidencePanel";
import { api, DEMO_LAUNCH_ID, ReachlineApiError } from "@/lib/api";
import type {
  AuditEvent, AuditResponse, MarketOutlets, NextWave, OrderStatus, Partner, PoolPreview,
  PartnerMatchResponse,
  Readiness, RetailerRequest, UserRole, Workspace,
} from "@/lib/types";

type Section = "overview" | "missions" | "markets" | "demand" | "partners" | "execution" | "availability" | "insights" | "connections" | "audit" | "retail" | "field";
type Session = { role: UserRole; name: string; email: string; mode: string };

const ReachlineMap = dynamic(() => import("@/components/ReachlineMap"), {
  ssr: false,
  loading: () => <div className="rl-map-loading">Loading interactive street mapâ€¦</div>,
});

const roleMeta: Record<UserRole, { label: string; short: string; tone: string; apiRole: string }> = {
  MANUFACTURER: { label: "Manufacturer", short: "RTM command", tone: "forest", apiRole: "RTM_MANAGER" },
  DISTRIBUTOR: { label: "Distributor", short: "Partner operations", tone: "amber", apiRole: "DISTRIBUTOR" },
  FIELD: { label: "Field representative", short: "Field companion", tone: "coral", apiRole: "FIELD_CONTRIBUTOR" },
  RETAILER: { label: "Retailer", short: "Retail portal", tone: "blue", apiRole: "RETAILER" },
  ANALYST: { label: "Analyst / reviewer", short: "Evidence intelligence", tone: "slate", apiRole: "RTM_MANAGER" },
};

const sectionTitles: Record<Section, { title: string; eyebrow: string; description: string }> = {
  overview: { title: "Market command centre", eyebrow: "REACHLINE / OVERVIEW", description: "One operational view of coverage, demand, partner execution and verified availability." },
  missions: { title: "Coverage missions", eyebrow: "PLAN / ASSIGN / IMPROVE", description: "Manufacturer-defined objectives, market decisions, accountable owners and measurable retail outcomes." },
  markets: { title: "Market & outlet intelligence", eyebrow: "MAP / UNDERSTAND", description: "Inspect the target outlet universe, product evidence and market coverage conditions." },
  demand: { title: "Demand desk", eyebrow: "RETAILER DEMAND / POOLING", description: "Capture replenishment needs and compare individual drops with pooled servicing." },
  partners: { title: "Channel partner network", eyebrow: "MATCH / COORDINATE", description: "Assess partner stock, service capacity and observed execution performance." },
  execution: { title: "Execution board", eyebrow: "ASSIGN / FULFIL", description: "Follow replenishment requests through acceptance, allocation, dispatch and delivery." },
  availability: { title: "Shelf verification", eyebrow: "VERIFY / CLOSE THE LOOP", description: "Record outlet-SKU observations and recalculate market readiness from current evidence." },
  insights: { title: "Performance intelligence", eyebrow: "MEASURE / IMPROVE", description: "Review outlet coverage, availability, fulfilment and cost-to-serve indicators." },
  connections: { title: "Data connections", eyebrow: "CONNECT / RECONCILE", description: "Review source data requirements and preview files before a governed import workflow is enabled." },
  audit: { title: "Decision & evidence history", eyebrow: "TRACE / GOVERN", description: "Inspect material events, actors, reasons and recorded decisions." },
  retail: { title: "Your shop, better connected", eyebrow: "RETAILER / REPLENISHMENT", description: "Request participating products, track replenishment and confirm what reaches your shop." },
  field: { title: "Today's field work", eyebrow: "FIELD / VERIFY", description: "Find assigned outlets, capture product evidence and sync a field observation." },
};

const navByRole: Record<UserRole, { section: Section; label: string; icon: typeof LayoutDashboard; group?: string }[]> = {
  MANUFACTURER: [
    { section: "overview", label: "Command centre", icon: LayoutDashboard },
    { section: "missions", label: "Coverage missions", icon: Waypoints, group: "PLAN & UNDERSTAND" },
    { section: "markets", label: "Markets & outlets", icon: MapPinned },
    { section: "demand", label: "Demand desk", icon: ShoppingBasket, group: "COORDINATE & EXECUTE" },
    { section: "partners", label: "Channel partners", icon: Truck },
    { section: "execution", label: "Execution board", icon: Route },
    { section: "availability", label: "Availability", icon: PackageCheck, group: "MEASURE & CONTROL" },
    { section: "insights", label: "Insights", icon: Gauge },
    { section: "connections", label: "Data connections", icon: CloudUpload },
    { section: "audit", label: "Audit history", icon: ShieldCheck },
  ],
  DISTRIBUTOR: [
    { section: "overview", label: "Partner overview", icon: LayoutDashboard },
    { section: "execution", label: "Fulfilment queue", icon: Package, group: "MY OPERATIONS" },
    { section: "demand", label: "Retailer demand", icon: ShoppingBasket },
    { section: "partners", label: "My performance", icon: Gauge },
    { section: "audit", label: "Activity history", icon: ClipboardCheck },
  ],
  FIELD: [
    { section: "field", label: "My field tasks", icon: MapPinned },
    { section: "markets", label: "Outlet explorer", icon: Store, group: "FIELD TOOLS" },
    { section: "availability", label: "Stock verification", icon: PackageCheck },
    { section: "audit", label: "My submissions", icon: ClipboardCheck },
  ],
  RETAILER: [
    { section: "retail", label: "Retail home", icon: Store },
    { section: "demand", label: "Request stock", icon: ShoppingBasket, group: "MY SHOP" },
    { section: "execution", label: "My orders", icon: Package },
    { section: "availability", label: "Stock check-in", icon: PackageCheck },
  ],
  ANALYST: [
    { section: "overview", label: "Overview", icon: LayoutDashboard },
    { section: "markets", label: "Market evidence", icon: MapPinned, group: "ANALYSIS" },
    { section: "insights", label: "Performance", icon: Gauge },
    { section: "partners", label: "Partner scorecards", icon: Truck },
    { section: "audit", label: "Audit history", icon: ShieldCheck },
  ],
};

const money = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
const pct = (n: number | null | undefined) => n == null ? "—" : `${n.toFixed(1)}%`;
const nice = (s: string) => s.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
const time = (s?: string | null) => s ? new Date(s).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "Not recorded";
const statusClass = (s: string) => s === "READY" || s === "DELIVERED" || s === "IN_STOCK" ? "rl-good" : s === "CONDITIONAL" || s === "ACCEPTED" || s === "ALLOCATED" || s === "DISPATCHED" ? "rl-warn" : s === "OUT_OF_STOCK" || s === "HOLD" || s === "REJECTED" ? "rl-bad" : "rl-muted";

function Metric({ label, value, detail, icon: Icon, accent = "green" }: { label: string; value: string | number; detail: string; icon: typeof Gauge; accent?: string }) {
  return <article className="rl-metric"><div className="rl-metric-top"><span>{label}</span><i className={`rl-metric-icon ${accent}`}><Icon size={18} /></i></div><strong>{value}</strong><small>{detail}</small></article>;
}
function Pill({ value }: { value: string }) { return <span className={`rl-pill ${statusClass(value)}`}>{nice(value)}</span>; }
function Empty({ title, detail }: { title: string; detail: string }) { return <div className="rl-empty"><PackageCheck size={25} /><b>{title}</b><span>{detail}</span></div>; }
function Panel({ title, eyebrow, action, children, className = "" }: { title: string; eyebrow?: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={`rl-panel ${className}`}><div className="rl-panel-head"><div>{eyebrow && <small>{eyebrow}</small>}<h3>{title}</h3></div>{action}</div><div className="rl-panel-body">{children}</div></section>;
}

export function WorkspaceApp() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [selectedMarket, setSelectedMarket] = useState("market-a");
  const [marketData, setMarketData] = useState<MarketOutlets | null>(null);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [requests, setRequests] = useState<RetailerRequest[]>([]);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [nextWave, setNextWave] = useState<NextWave | null>(null);
  const [section, setSection] = useState<Section>("overview");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [apiState, setApiState] = useState<"online" | "offline">("offline");
  const [notice, setNotice] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedRequests, setSelectedRequests] = useState<string[]>(["req-a-001", "req-a-002", "req-a-003"]);
  const [individualCost, setIndividualCost] = useState("2500");
  const [pooledCost, setPooledCost] = useState("5000");
  const [pool, setPool] = useState<PoolPreview | null>(null);
  const [newOutlet, setNewOutlet] = useState("outlet-a-24");
  const [newQuantity, setNewQuantity] = useState("4");
  const [stockOutlet, setStockOutlet] = useState("outlet-a-24");
  const [stockStatus, setStockStatus] = useState<"IN_STOCK" | "OUT_OF_STOCK" | "UNKNOWN">("IN_STOCK");
  const [stockQty, setStockQty] = useState("12");
  const [stockReason, setStockReason] = useState("Routine outlet verification during the Reachline demo.");
  const [approvalReason, setApprovalReason] = useState("Manager-approved after reviewing current outlet evidence and the configured policy.");
  const [costPreviewError, setCostPreviewError] = useState("");
  const [filePreview, setFilePreview] = useState<{ name: string; rows: number; headers: string[] } | null>(null);

  const role = session?.role || "MANUFACTURER";
  const actorId = session?.email || "demo-user";
  const visibleNav = navByRole[role];
  const selectedMarketRow = workspace?.markets.find(m => m.market.id === selectedMarket) || workspace?.markets[0];
  const currentMeta = sectionTitles[section];

  const refresh = useCallback(async (marketId: string) => {
    const [ws, partnerResponse, requestResponse, auditResponse] = await Promise.all([
      api.workspace(DEMO_LAUNCH_ID), api.partners(DEMO_LAUNCH_ID), api.requests(DEMO_LAUNCH_ID), api.audit(DEMO_LAUNCH_ID),
    ]);
    const chosen = ws.markets.some(m => m.market.id === marketId) ? marketId : ws.markets[0]?.market.id || "market-a";
    const [outletsResponse, readinessResponse, waveResponse] = await Promise.all([
      api.outlets(DEMO_LAUNCH_ID, chosen), api.readiness(DEMO_LAUNCH_ID, chosen), api.nextWave(DEMO_LAUNCH_ID, chosen),
    ]);
    setWorkspace(ws); setPartners(partnerResponse.partners); setRequests(requestResponse.requests); setAudit(auditResponse.events);
    setMarketData(outletsResponse); setReadiness(readinessResponse); setNextWave(waveResponse); setSelectedMarket(chosen); setApiState("online");
    setNewOutlet(current => outletsResponse.outlets.some(o => o.id === current) ? current : (outletsResponse.outlets[0]?.id || ""));
    setStockOutlet(current => outletsResponse.outlets.some(o => o.id === current) ? current : (outletsResponse.outlets[0]?.id || ""));
  }, []);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("reachline-demo-session");
      if (!raw) { router.replace("/login"); return; }
      const parsed = JSON.parse(raw) as Session;
      if (!parsed.role || !roleMeta[parsed.role]) { router.replace("/login"); return; }
      setSession(parsed);
      setSection(parsed.role === "RETAILER" ? "retail" : parsed.role === "FIELD" ? "field" : "overview");
    } catch { router.replace("/login"); }
  }, [router]);

  useEffect(() => {
    if (!session) return;
    let live = true;
    setLoading(true);
    api.health().then(() => refresh("market-a")).catch((e: unknown) => {
      if (!live) return;
      setApiState("offline"); setNotice({ type: "error", text: e instanceof Error ? e.message : "Could not connect to Reachline API." });
    }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [session, refresh]);

  const notify = (text: string, type: "ok" | "error" = "ok") => setNotice({ text, type });
  const withBusy = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await fn(); } catch (e) { notify(e instanceof Error ? e.message : "The action could not be completed.", "error"); }
    finally { setBusy(false); }
  };
  const selectSection = (next: Section) => { setSection(next); setMobileNav(false); setQuery(""); };
  const changeMarket = (id: string) => void withBusy(async () => { await refresh(id); setPool(null); });
  const signOut = () => { sessionStorage.removeItem("reachline-demo-session"); router.push("/"); };
  const resetDemo = () => void withBusy(async () => { await api.reset(); await refresh(selectedMarket); setPool(null); notify("Synthetic demo has been reset to its original state."); });

  const allMarkets = workspace?.markets || [];
  const allOutlets = marketData?.outlets || [];
  const allNewRequests = requests.filter(r => r.status === "NEW");
  const totalOutlets = allMarkets.reduce((a, b) => a + b.readiness.target_outlet_count, 0);
  const totalInStock = allMarkets.reduce((a, b) => a + b.readiness.verified_in_stock_count, 0);
  const totalUnavailable = allMarkets.reduce((a, b) => a + b.readiness.verified_out_of_stock_count, 0);
  const totalEvidence = allMarkets.reduce((a, b) => a + b.readiness.fresh_verified_count, 0);
  const activeOutlets = allMarkets.filter(m => m.readiness.verified_in_stock_count > 0).length;
  const visibleRequests = requests.filter(r => (role !== "RETAILER" || r.outlet_id === newOutlet) && (!query || `${r.id} ${r.outlet_name} ${r.status} ${r.partner_name || ""}`.toLowerCase().includes(query.toLowerCase())));
  const selectedNew = allNewRequests.filter(r => selectedRequests.includes(r.id));
  const todayTasks = allOutlets.filter(o => o.state !== "IN_STOCK").slice(0, 8);
  const missionLabel = workspace ? `${workspace.launch.brand} ${workspace.launch.product_name}` : "Coverage Mission";
  const productInfo = workspace ? `${workspace.launch.pack_size} · ${workspace.launch.category}` : "Product / SKU";

  async function createRequest() {
    const amount = Number(newQuantity);
    if (!Number.isFinite(amount) || amount < 1) { notify("Enter a valid order quantity.", "error"); return; }
    await withBusy(async () => {
      await api.createRequest({ launch_id: DEMO_LAUNCH_ID, market_id: selectedMarket, outlet_id: newOutlet, quantity: amount, note: "Retailer replenishment request submitted through Reachline." , actor_id: actorId });
      await refresh(selectedMarket); notify("Replenishment request submitted to the synthetic demo network.");
    });
  }
  async function updateRequest(item: RetailerRequest, status: OrderStatus) {
    const reason = status === "REJECTED" ? "Partner cannot fulfil within the current service window." : `Request moved to ${nice(status)} by ${roleMeta[role].label}.`;
    await withBusy(async () => { await api.updateRequest(item.id, { status, actor_id: actorId, actor_role: roleMeta[role].apiRole, reason }); await refresh(selectedMarket); notify(`${item.id} updated to ${nice(status)}.`); });
  }
  async function runPoolPreview() {
    if (selectedNew.length < 2) { setCostPreviewError("Select at least two new replenishment requests from the same market and SKU."); return; }
    await withBusy(async () => {
      const result = await api.poolPreview({ launch_id: DEMO_LAUNCH_ID, request_ids: selectedNew.map(r => r.id), individual_delivery_cost_per_drop: Number(individualCost), pooled_route_total_cost: Number(pooledCost), actor_id: actorId });
      setPool(result); setCostPreviewError(""); notify("Pooled delivery economics calculated from your cost assumptions.");
    });
  }
  async function submitStock() {
    const amount = stockStatus === "IN_STOCK" ? Number(stockQty) : stockStatus === "OUT_OF_STOCK" ? 0 : null;
    await withBusy(async () => {
      const result = await api.addStock({ launch_id: DEMO_LAUNCH_ID, outlet_id: stockOutlet, quantity: amount, status: stockStatus, evidence_type: role === "RETAILER" ? "RETAILER_SELF_REPORTED" : "FIELD_VERIFIED", actor_id: actorId, reason: stockReason });
      await refresh(result.market_id); notify(`Stock evidence saved. ${result.readiness.status.replaceAll("_", " ")} recalculated for this market.`);
    });
  }
  async function approveMission() {
    if (!readiness || readiness.status !== "READY") { notify("The current market does not meet the configured readiness policy.", "error"); return; }
    await withBusy(async () => { await api.releaseActivation(DEMO_LAUNCH_ID, selectedMarket, actorId); await refresh(selectedMarket); notify("Manager approval recorded. Activation release is now visible in the audit history."); });
  }
  async function previewFile(file?: File) {
    if (!file) return;
    const raw = await file.text();
    const rows = raw.split(/\r?\n/).filter(Boolean);
    const headers = (rows[0] || "").split(",").map(v => v.replace(/^\"|\"$/g, "").trim());
    setFilePreview({ name: file.name, rows: Math.max(0, rows.length - 1), headers });
  }

  if (!session || loading) return <div className="rl-loading"><div className="rl-loading-orbit"><Brand /></div><h2>Preparing your Reachline workspace</h2><p>Connecting market evidence, partner capacity and coverage activity.</p><span className="rl-loading-line"><i /></span></div>;
  if (!workspace || !readiness) return <div className="rl-offline"><Brand /><h1>Reachline needs its decision engine.</h1><p>Start the API service, then reconnect. Your demo session is still available.</p><code>http://127.0.0.1:8000/api/v1/health</code><button onClick={() => void withBusy(async () => { await refresh(selectedMarket); notify("Connected to Reachline API."); })}><RefreshCw size={15} /> Retry connection</button><button className="rl-link-button" onClick={signOut}>Sign out</button></div>;

  const page = currentMeta;
  const nav = visibleNav;

  return (
    <div className="rl-app-shell">
      <aside className={`rl-sidebar ${mobileNav ? "open" : ""}`}>
        <div className="rl-sidebar-brand"><Brand /><button className="rl-mobile-close" onClick={() => setMobileNav(false)}><X size={18} /></button></div>
        <div className="rl-org-switch"><span className="rl-org-mark"><Factory size={16} /></span><span><b>GBfoods Nigeria</b><small>Demo organisation</small></span><ChevronDown size={14} /></div>
        <div className="rl-environment"><i /> SYNTHETIC OPERATING ENVIRONMENT</div>
        <nav className="rl-side-nav">
          {nav.map((item, index) => { const Icon = item.icon; const previous = nav[index - 1]; return <div key={item.section}>{item.group && <small className="rl-nav-group">{item.group}</small>}<button className={section === item.section ? "active" : ""} onClick={() => selectSection(item.section)}><Icon size={17} /><span>{item.label}</span>{section === item.section && <i className="rl-nav-active" />}</button>{!item.group && previous?.group && <div className="rl-nav-gap" />}</div>; })}
        </nav>
        <div className="rl-sidebar-bottom"><div className="rl-security-icon"><ShieldCheck size={17} /></div><b>Decisions stay accountable.</b><span>Recommendations are explainable. Commercial actions require an authorised human decision.</span></div>
        <div className="rl-sidebar-footer"><span>REACHLINE / 1.0</span><span>ROUTE-TO-MARKET</span></div>
      </aside>
      {mobileNav && <button className="rl-backdrop" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}
      <div className="rl-main">
        <header className="rl-topbar">
          <div className="rl-topbar-left"><button className="rl-menu-button" onClick={() => setMobileNav(true)}><Menu size={20} /></button><div className="rl-breadcrumb"><span>Reachline</span><b>/</b>{page.title}</div></div>
          <div className="rl-topbar-right"><div className="rl-api-state"><i className={apiState === "online" ? "online" : "offline"} />{apiState === "online" ? "Decision engine connected" : "Offline"}</div><button className="rl-icon-button" title="Refresh" onClick={() => void withBusy(async () => { await refresh(selectedMarket); notify("Workspace refreshed."); })} disabled={busy}><RefreshCw size={16} /></button><div className="rl-user-menu"><span className="rl-avatar">{session.name.split(" ").map(v => v[0]).slice(0, 2).join("").toUpperCase()}</span><span><b>{session.name}</b><small>{roleMeta[role].label}</small></span><button onClick={signOut} title="Sign out"><LogOut size={16} /></button></div></div>
        </header>
        <main className="rl-content">
          <div className="rl-page-head"><div><div className="rl-eyebrow"><i />{page.eyebrow}</div><h1>{page.title}</h1><p>{page.description}</p></div><div className="rl-page-actions"><span className="rl-demo-tag">● SYNTHETIC DEMO DATA</span>{role === "MANUFACTURER" && <button className="rl-button secondary" onClick={resetDemo} disabled={busy}><RefreshCw size={14} /> Reset scenario</button>}</div></div>
          {notice && <div className={`rl-notice ${notice.type}`}><span>{notice.type === "ok" ? <CheckCircle2 size={16} /> : <CircleAlert size={16} />}{notice.text}</span><button onClick={() => setNotice(null)}><X size={14} /></button></div>}
          {apiState === "offline" && <div className="rl-api-warning"><CircleAlert size={15} /> Data may be out of date because the API is not connected.</div>}

          {section === "overview" && <OverviewPage workspace={workspace} markets={allMarkets} outlets={marketData?.outlets || []} requests={requests} partners={partners} selectedMarket={selectedMarket} setMarket={changeMarket} approve={approveMission} busy={busy} nextWave={nextWave} actorRole={role} />}
          {section === "missions" && <MissionsPage workspace={workspace} markets={allMarkets} selectedMarket={selectedMarket} setMarket={changeMarket} readiness={readiness} nextWave={nextWave} approve={approveMission} busy={busy} />}
          {section === "markets" && <MarketsPage markets={allMarkets} selectedMarket={selectedMarket} setMarket={changeMarket} data={marketData} query={query} setQuery={setQuery} role={role} />}
          {section === "demand" && <DemandPage role={role} requests={visibleRequests} actorId={actorId} onChanged={() => void refresh(selectedMarket)} outlets={allOutlets} selectedMarket={selectedMarket} setMarket={changeMarket} markets={allMarkets} selected={selectedRequests} setSelected={setSelectedRequests} individualCost={individualCost} setIndividualCost={setIndividualCost} pooledCost={pooledCost} setPooledCost={setPooledCost} pool={pool} runPool={runPoolPreview} poolError={costPreviewError} outlet={newOutlet} setOutlet={setNewOutlet} quantity={newQuantity} setQuantity={setNewQuantity} createRequest={createRequest} busy={busy} update={updateRequest} />}
          {section === "partners" && <PartnersPage partners={partners} role={role} />}
          {section === "execution" && <ExecutionPage role={role} requests={visibleRequests} audit={audit} update={updateRequest} query={query} setQuery={setQuery} busy={busy} />}
          {section === "availability" && <>
            <AvailabilityPage role={role} data={marketData} markets={allMarkets} selectedMarket={selectedMarket} setMarket={changeMarket} outlet={stockOutlet} setOutlet={setStockOutlet} status={stockStatus} setStatus={setStockStatus} quantity={stockQty} setQuantity={setStockQty} reason={stockReason} setReason={setStockReason} submit={submitStock} busy={busy} readiness={readiness} />
            {(role === "MANUFACTURER" || role === "ANALYST") && <PhotoEvidencePanel role="MANUFACTURER" marketId={selectedMarket} outletId={stockOutlet} actorId={actorId} onChange={() => void refresh(selectedMarket)} />}
          </>}
          {section === "field" && <FieldPage outlets={todayTasks} allOutlets={allOutlets} selectedMarket={selectedMarket} setMarket={changeMarket} markets={allMarkets} stockOutlet={stockOutlet} setStockOutlet={setStockOutlet} submit={submitStock} busy={busy} />}
          {section === "retail" && <RetailPage session={session} requests={requests} outlets={allOutlets} selectedMarket={selectedMarket} setMarket={changeMarket} markets={allMarkets} outlet={newOutlet} setOutlet={setNewOutlet} quantity={newQuantity} setQuantity={setNewQuantity} create={createRequest} update={updateRequest} busy={busy} onEvidenceChange={() => void refresh(selectedMarket)} />}
          {section === "insights" && <InsightsPage workspace={workspace} markets={allMarkets} partners={partners} requests={requests} audit={audit} nextWave={nextWave} />}
          {section === "connections" && <ConnectionsPage preview={filePreview} onFile={previewFile} />}
          {section === "audit" && <AuditPage events={audit} />}
          <footer className="rl-footer"><Brand /><span>Adaptive Coverage Orchestration · Evidence-led Route-to-Market</span><span>{workspace.data_label}</span></footer>
        </main>
      </div>
      <nav className="rl-mobile-tabs">{nav.slice(0, 4).map(item => { const Icon = item.icon; return <button key={item.section} className={section === item.section ? "active" : ""} onClick={() => selectSection(item.section)}><Icon size={17} /><span>{item.label.split(" ")[0]}</span></button>; })}</nav>
    </div>
  );
}

function OverviewPage({ workspace, markets, outlets, requests, partners, selectedMarket, setMarket, approve, busy, nextWave, actorRole }: { workspace: Workspace; markets: Workspace["markets"]; outlets: MarketOutlets["outlets"]; requests: RetailerRequest[]; partners: Partner[]; selectedMarket: string; setMarket: (id: string) => void; approve: () => void; busy: boolean; nextWave: NextWave | null; actorRole: UserRole }) {
  const total = markets.reduce((s, m) => s + m.readiness.target_outlet_count, 0);
  const stocked = markets.reduce((s, m) => s + m.readiness.verified_in_stock_count, 0);
  const gaps = markets.reduce((s, m) => s + m.readiness.verified_out_of_stock_count, 0);
  const ready = markets.filter(m => m.readiness.status === "READY").length;
  const chosen = markets.find(m => m.market.id === selectedMarket) || markets[0];
  return <>
    <div className="rl-metric-grid"><Metric label="Target retail outlets" value={total} detail="Across 3 synthetic market clusters" icon={Store} accent="orange" /><Metric label="Verified in stock" value={`${stocked}/${total}`} detail={`${total ? (stocked / total * 100).toFixed(1) : 0}% of target outlet universe`} icon={PackageCheck} /><Metric label="Confirmed unavailable" value={gaps} detail="Fresh evidence confirms no sellable stock" icon={CircleAlert} accent="coral" /><Metric label="Ready markets" value={`${ready}/${markets.length}`} detail="Passing current policy requirements" icon={BadgeCheck} accent="gold" /></div>
    <div className="rl-grid-main">
      <Panel title="Market coverage network" eyebrow="STREET MAP / SELECTED MARKET" action={<span className="rl-chip">{chosen.market.name}</span>}>
        <ReachlineMap market={chosen.market} outlets={outlets} compact />
      </Panel>
      <Panel title="Market decisions" eyebrow="COVERAGE MISSION / MARKET STATUS">{markets.map(m=><button className={`rl-market-line ${selectedMarket===m.market.id?"chosen":""}`} key={m.market.id} onClick={()=>setMarket(m.market.id)}><span className="rl-market-letter">{m.market.id.slice(-1).toUpperCase()}</span><span className="rl-market-text"><b>{m.market.name}</b><small>{m.readiness.verified_in_stock_count} available · {m.readiness.verified_out_of_stock_count} unavailable · {m.readiness.unknown_count+m.readiness.stale_count} unknown/stale</small></span><Pill value={m.readiness.status}/><ArrowUpRight size={15}/></button>)}</Panel>
    </div>
    <div className="rl-grid-main rl-gap-top">
      <Panel title="Selected coverage mission" eyebrow="MANUFACTURER OBJECTIVE" action={<Pill value={chosen.readiness.status}/>}>
        <div className="rl-mission-summary"><div><small>PRODUCT</small><b>{workspace.launch.brand} {workspace.launch.product_name}</b><span>{workspace.launch.pack_size} · {workspace.launch.category}</span></div><div><small>MARKET</small><b>{chosen.market.name}</b><span>{chosen.readiness.target_outlet_count} target outlets</span></div><div><small>AVAILABILITY</small><b>{pct(chosen.readiness.availability_percent)}</b><span>Among valid stock checks</span></div></div>
        <div className="rl-readiness-bar"><span style={{width:`${Math.min(100,chosen.readiness.evidence_coverage_percent)}%`}}/></div><div className="rl-split-caption"><span>Evidence coverage</span><b>{pct(chosen.readiness.evidence_coverage_percent)}</b></div>
        <div className="rl-action-row"><div><b>{chosen.readiness.status === "READY" ? "The market meets the configured policy." : "A coverage intervention is required."}</b><small>{chosen.readiness.explanation}</small></div>{actorRole === "MANUFACTURER" && <button className="rl-button primary" onClick={approve} disabled={busy || chosen.readiness.status !== "READY"}>Approve release <ArrowRight size={14}/></button>}</div>
      </Panel>
      <Panel title="Recommended next move" eyebrow="OUTCOME INTELLIGENCE"><div className="rl-next-decision"><span className="rl-next-icon"><Zap size={19}/></span><div><b>{nextWave?.decision || "WAIT FOR EVIDENCE"}</b><p>{nextWave?.explanation || "Select a market to load the next-wave recommendation."}</p></div></div>{(nextWave?.evidence || []).map(e=><div className="rl-evidence-bullet" key={e}><CheckCircle2 size={14}/>{e}</div>)}<small className="rl-muted-note">{nextWave?.data_label || "Synthetic recommendation model"}</small></Panel>
    </div>
    <div className="rl-section-intro"><div><small>RECENT ACTIVITY</small><h2>Demand and execution in motion.</h2></div><span>{requests.length} replenishment records · {partners.length} partner profiles</span></div>
    <div className="rl-mini-cards"><div className="rl-mini-card"><ShoppingBasket size={18}/><b>{requests.filter(r=>r.status==="NEW").length}</b><span>New retailer requests</span></div><div className="rl-mini-card"><Truck size={18}/><b>{partners.length}</b><span>Partner service profiles</span></div><div className="rl-mini-card"><PackageCheck size={18}/><b>{requests.filter(r=>r.status==="DELIVERED").length}</b><span>Delivered requests</span></div><div className="rl-mini-card"><Clock3 size={18}/><b>{requests.filter(r=>r.status==="DISPATCHED").length}</b><span>In transit</span></div></div>
  </>;
}

function MissionsPage({ workspace, markets, selectedMarket, setMarket, readiness, nextWave, approve, busy }: { workspace: Workspace; markets: Workspace["markets"]; selectedMarket: string; setMarket: (id: string)=>void; readiness: Readiness; nextWave: NextWave|null; approve: ()=>void; busy: boolean }) {
  return <><Panel title="Gino market expansion mission" eyebrow="CM-001 / ACTIVE DEMONSTRATION OBJECTIVE" className="rl-mission-hero"><div className="rl-mission-banner"><div><span>MANUFACTURER-DEFINED COVERAGE OBJECTIVE</span><h2>Increase {workspace.launch.brand} {workspace.launch.product_name} availability across priority general-trade outlets.</h2><p>One objective is evaluated separately for each target market, using outlet evidence, partner stock and delivery capacity.</p></div><div className="rl-mission-orbit"><Waypoints size={42}/><small>ONE MISSION<br/>THREE CLUSTERS</small></div></div></Panel><div className="rl-market-tabs">{markets.map(m=><button key={m.market.id} className={selectedMarket===m.market.id?"active":""} onClick={()=>setMarket(m.market.id)}>{m.market.name}<Pill value={m.readiness.status}/></button>)}</div><div className="rl-grid-main"><Panel title="Mission scope" eyebrow="OBJECTIVE / PRODUCT / OUTLET UNIVERSE"><div className="rl-scope-grid"><div><small>BRAND</small><b>{workspace.launch.brand}</b></div><div><small>PRIORITY PRODUCT</small><b>{workspace.launch.product_name}</b></div><div><small>SKU</small><b>{workspace.launch.sku_id}</b></div><div><small>PACK</small><b>{workspace.launch.pack_size}</b></div><div><small>READINESS POLICY</small><b>{workspace.launch.policy_version}</b></div><div><small>EVIDENCE FRESHNESS</small><b>{workspace.launch.policy.max_evidence_age_hours} hours</b></div></div></Panel><Panel title="Current market decision" eyebrow="DETERMINISTIC BACKEND OUTPUT"><Pill value={readiness.status}/><h2 className="rl-large-number">{pct(readiness.availability_percent)}</h2><p className="rl-muted-paragraph">Valid in-stock observations as a share of valid checks. Evidence coverage is tracked separately at {pct(readiness.evidence_coverage_percent)}.</p>{readiness.blockers.map(b=><div className="rl-blocker" key={b}><CircleAlert size={14}/>{b}</div>)}{readiness.warnings.map(b=><div className="rl-warning" key={b}><CircleAlert size={14}/>{b}</div>)}<button className="rl-button primary" onClick={approve} disabled={busy||readiness.status!=="READY"}>Approve mission release <ArrowRight size={14}/></button></Panel></div><Panel title="Next-wave recommendation" eyebrow="POST-MISSION LEARNING"><b>{nextWave?.decision || "—"}</b><p>{nextWave?.explanation}</p>{nextWave?.evidence.map(e=><div className="rl-evidence-bullet" key={e}><Check size={13}/>{e}</div>)}</Panel></>;
}

function MarketsPage({ markets, selectedMarket, setMarket, data, query, setQuery, role }: { markets: Workspace["markets"]; selectedMarket: string; setMarket: (id: string)=>void; data: MarketOutlets|null; query: string; setQuery: (s:string)=>void; role: UserRole }) {
  const filtered = data?.outlets.filter(o=>`${o.name} ${o.id} ${o.channel} ${o.state}`.toLowerCase().includes(query.toLowerCase())) || [];
  return <>
    <div className="rl-market-tabs">{markets.map(m=><button key={m.market.id} className={selectedMarket===m.market.id?"active":""} onClick={()=>setMarket(m.market.id)}>{m.market.name}<Pill value={m.readiness.status}/></button>)}</div>
    <div className="rl-grid-main">
      <Panel title="Geospatial outlet network" eyebrow={role==="FIELD"?"FIELD OUTLET EXPLORER":"MARKET INTELLIGENCE"}>
        {data ? <ReachlineMap market={data.market} outlets={data.outlets}/> : <Empty title="Market coordinates unavailable" detail="Select a market and wait for its outlet records to load."/>}
      </Panel>
      <Panel title="Selected market profile" eyebrow="MARKET INTELLIGENCE">
        <h2>{data?.market.name}</h2>
        <p>{data?.market.description}</p>
        <div className="rl-scope-grid">
          <div><small>TARGET OUTLETS</small><b>{data?.outlets.length||0}</b></div>
          <div><small>GEOGRAPHY SOURCE</small><b>{nice(data?.market.geography_source||"unknown")}</b></div>
          <div><small>POPULATION</small><b>{data?.market.population_estimate??"Not supplied"}</b></div>
          <div><small>DATA CLASS</small><b>{data?.data_label || "Not supplied"}</b></div>
        </div>
        <div className="rl-info-strip"><ShieldCheck size={15}/><span>Map pins use the coordinates held in the current API records. Synthetic records are not surveyed or verified retail locations.</span></div>
      </Panel>
    </div>
    <Panel title="Outlet-SKU evidence register" eyebrow="OUTLET UNIVERSE" action={<div className="rl-search"><Search size={14}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search outlet, channel or status"/></div>}>
      <div className="rl-table-wrap"><table className="rl-table"><thead><tr><th>Outlet</th><th>Channel</th><th>Priority</th><th>Availability state</th><th>Quantity</th><th>Last observation</th></tr></thead><tbody>{filtered.map(o=><tr key={o.id}><td><b>{o.name}</b><small className="rl-code">{o.id}</small></td><td>{nice(o.channel)}</td><td>{o.priority_tier}</td><td><Pill value={o.state}/></td><td>{o.quantity??"â€”"}</td><td>{time(o.observed_at)}</td></tr>)}</tbody></table>{filtered.length===0&&<Empty title="No matching outlets" detail="Change the search query or select another market."/>}</div>
      <div className="rl-table-foot">{filtered.length} outlets shown Â· {data?.data_label}</div>
    </Panel>
  </>;
}

function DemandPage({
  role, requests, outlets, selectedMarket, setMarket, markets, selected, setSelected,
  individualCost, setIndividualCost, pooledCost, setPooledCost, pool, runPool, poolError,
  outlet, setOutlet, quantity, setQuantity, createRequest, busy, update, actorId, onChanged,
}: {
  role: UserRole;
  requests: RetailerRequest[];
  outlets: MarketOutlets["outlets"];
  selectedMarket: string;
  setMarket: (id: string)=>void;
  markets: Workspace["markets"];
  selected: string[];
  setSelected: (ids: string[])=>void;
  individualCost: string;
  setIndividualCost: (s: string)=>void;
  pooledCost: string;
  setPooledCost: (s: string)=>void;
  pool: PoolPreview|null;
  runPool: ()=>void;
  poolError: string;
  outlet: string;
  setOutlet: (s:string)=>void;
  quantity: string;
  setQuantity: (s:string)=>void;
  createRequest: ()=>void;
  busy: boolean;
  update: (r:RetailerRequest,s:OrderStatus)=>void;
  actorId: string;
  onChanged: ()=>void;
}) {
  const isRetailer = role === "RETAILER";
  const canMatch = role === "MANUFACTURER";
  const [matchResult, setMatchResult] = useState<PartnerMatchResponse|null>(null);
  const [chosenPartner, setChosenPartner] = useState("");
  const [matching, setMatching] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [matchError, setMatchError] = useState("");
  const [matchMessage, setMatchMessage] = useState("");
  const selectedNew = requests.filter(r => selected.includes(r.id) && r.status === "NEW");

  async function findPartnerMatches() {
    setMatchError("");
    setMatchMessage("");
    setChosenPartner("");
    if (selectedNew.length === 0) {
      setMatchError("Select at least one NEW replenishment request first.");
      return;
    }
    setMatching(true);
    try {
      const result = await api.matchPartners({
        launch_id: DEMO_LAUNCH_ID,
        request_ids: selectedNew.map(r => r.id),
      });
      setMatchResult(result);
      setChosenPartner(result.recommended_partner_id || "");
      setMatchMessage(
        result.recommended_partner_id
          ? "A recommended candidate is available. Review the eligibility gates and reasons before assigning."
          : "No candidate currently meets both the declared stock and delivery-capacity gates.",
      );
    } catch (error) {
      setMatchError(error instanceof Error ? error.message : "Partner matching failed.");
      setMatchResult(null);
    } finally {
      setMatching(false);
    }
  }

  async function assignSelectedPartner() {
    if (!matchResult || !chosenPartner) return;
    setAssigning(true);
    setMatchError("");
    setMatchMessage("");
    try {
      const result = await api.assignPartner({
        launch_id: DEMO_LAUNCH_ID,
        request_ids: matchResult.request_ids,
        partner_id: chosenPartner,
        actor_id: actorId,
        actor_role: roleMeta[role].apiRole,
      });
      setSelected([]);
      setMatchResult(null);
      setChosenPartner("");
      setMatchMessage(`${result.partner_name} assigned to ${result.assigned_request_ids.length} selected request(s). Assignment recorded in audit history.`);
      onChanged();
    } catch (error) {
      setMatchError(error instanceof Error ? error.message : "Partner assignment failed.");
    } finally {
      setAssigning(false);
    }
  }

  return <>
    <div className="rl-grid-main">
      <Panel title={isRetailer ? "Request replenishment" : "Retailer demand queue"} eyebrow={isRetailer ? "YOUR SHOP / NEW REQUEST" : "REQUEST CAPTURE / OPEN DEMAND"}>
        <div className="rl-form-grid">
          <label>Market<select value={selectedMarket} onChange={e=>setMarket(e.target.value)}>{markets.map(m=><option key={m.market.id} value={m.market.id}>{m.market.name}</option>)}</select></label>
          <label>Retail outlet<select value={outlet} onChange={e=>setOutlet(e.target.value)}>{outlets.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
          <label>Quantity (cartons)<input type="number" min="1" max="500" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
          <label>Requested window<select defaultValue="NEXT_AVAILABLE"><option value="NEXT_AVAILABLE">Next available</option><option value="TODAY">Today</option><option value="NEXT_48_HOURS">Next 48 hours</option></select></label>
        </div>
        <div className="rl-form-actions"><span className="rl-muted-note">New requests are matched against the market's synthetic partner candidates when possible.</span><button className="rl-button primary" onClick={createRequest} disabled={busy}><Plus size={15}/> Submit replenishment</button></div>
      </Panel>
      <Panel title="Demand pooling preview" eyebrow="PATH A / DENSE RETAIL">
        <p className="rl-muted-paragraph">Select two or more NEW requests for the same market and SKU. Enter the individual-drop and consolidated-route costs to compare service economics.</p>
        <div className="rl-form-grid">
          <label>Individual delivery cost / drop (â‚¦)<input type="number" min="0" value={individualCost} onChange={e=>setIndividualCost(e.target.value)}/></label>
          <label>Pooled route total cost (â‚¦)<input type="number" min="0" value={pooledCost} onChange={e=>setPooledCost(e.target.value)}/></label>
        </div>
        <button className="rl-button dark" onClick={runPool} disabled={busy||selected.length<2}><Waypoints size={15}/> Calculate pooled economics</button>
        {poolError&&<div className="rl-error-text">{poolError}</div>}
        {pool&&<div className="rl-pool-result">
          <div><small>ESTIMATED COST DIFFERENCE</small><strong>{money(pool.estimated_saving)}</strong><b>{pool.estimated_saving_percent===null?"â€”":`${pool.estimated_saving_percent.toFixed(1)}% lower under entered assumptions`}</b></div>
          <div className="rl-pool-stats"><span><b>{money(pool.individual_total_cost)}</b><small>Separate drops</small></span><span><b>{money(pool.pooled_route_total_cost)}</b><small>One pooled route</small></span><span><b>{money(pool.cost_per_outlet_pooled)}</b><small>Per outlet pooled</small></span><span><b>{pool.total_quantity}</b><small>Cartons requested</small></span></div>
          <small className="rl-caution">{pool.assumption_label} Â· {pool.data_label}</small>
        </div>}
      </Panel>
    </div>

    {canMatch&&<Panel title="Adaptive distributor matching" eyebrow="MATCH / EXPLAIN / ASSIGN">
      <div className="rl-match-intro">
        <div><b>{selectedNew.length} NEW requests selected</b><small>The matcher checks market, SKU, declared stock threshold, outlet capacity and observed request history.</small></div>
        <button className="rl-button primary" onClick={()=>void findPartnerMatches()} disabled={matching||assigning||selectedNew.length===0}>
          <Waypoints size={14}/>{matching?"Evaluating partnersâ€¦":"Find best-fit partners"}
        </button>
      </div>
      {matchError&&<div className="rl-place-error">{matchError}</div>}
      {matchMessage&&<div className="rl-place-message">{matchMessage}</div>}
      {matchResult&&<>
        <div className="rl-match-context">
          <span><b>{matchResult.selected_outlet_count}</b> outlets</span>
          <span><b>{matchResult.requested_quantity_cartons}</b> cartons requested</span>
          <span><b>{matchResult.candidates.filter(c=>c.eligible).length}</b> eligible candidates</span>
        </div>
        <div className="rl-match-candidates">
          {matchResult.candidates.map(candidate=><article className={`rl-match-card ${!candidate.eligible?"ineligible":chosenPartner===candidate.partner_id?"chosen":""}`} key={candidate.partner_id}>
            <div className="rl-match-card-head">
              <div><small>RANK #{candidate.rank}</small><b>{candidate.name}</b></div>
              <Pill value={candidate.eligible?"ELIGIBLE":"NOT_ELIGIBLE"}/>
            </div>
            <div className="rl-match-metrics">
              <div><small>DECLARED STOCK</small><b>{candidate.available_stock_qty.toLocaleString()} / {candidate.required_stock_qty.toLocaleString()}</b></div>
              <div><small>OUTLET CAPACITY</small><b>{candidate.remaining_delivery_capacity_outlets} free / {candidate.delivery_capacity_outlets} total</b></div>
              <div><small>DELIVERY COMPLETION</small><b>{candidate.delivery_completion_rate_percent===null?"No history":pct(candidate.delivery_completion_rate_percent)}</b></div>
              <div><small>ACCEPTANCE</small><b>{candidate.acceptance_rate_percent===null?"No history":pct(candidate.acceptance_rate_percent)}</b></div>
            </div>
            <div className="rl-match-reasons">{candidate.reasons.map(reason=><span key={reason}>{reason}</span>)}</div>
            {candidate.eligible&&<button className={`rl-button tiny ${chosenPartner===candidate.partner_id?"primary":"secondary"}`} onClick={()=>setChosenPartner(candidate.partner_id)}>
              {chosenPartner===candidate.partner_id?"Selected for assignment":"Select this partner"}
            </button>}
          </article>)}
          {matchResult.candidates.length===0&&<Empty title="No matching partner profiles" detail="No demo partner is configured for this market and mission SKU."/>}
        </div>
        <div className="rl-info-strip"><CircleAlert size={15}/><span>{matchResult.stock_unit_note}</span></div>
        <div className="rl-form-actions">
          <span className="rl-muted-note">Selected NEW requests are assigned; the chosen partner becomes the active market partner used by readiness. Unselected existing requests keep their current assignment.</span>
          <button className="rl-button primary" onClick={()=>void assignSelectedPartner()} disabled={!chosenPartner||assigning||!matchResult.candidates.some(c=>c.partner_id===chosenPartner&&c.eligible)}>
            {assigning?"Assigningâ€¦":"Assign selected requests"}
          </button>
        </div>
      </>}
    </Panel>}

    <Panel title="Replenishment requests" eyebrow="OUTLET-SKU DEMAND" action={<span className="rl-chip">{requests.length} records</span>}>
      <div className="rl-table-wrap"><table className="rl-table"><thead><tr><th>Select</th><th>Request</th><th>Retail outlet</th><th>Quantity</th><th>Partner</th><th>Status</th><th>Next action</th></tr></thead>
        <tbody>{requests.map(r=><tr key={r.id}>
          <td><input type="checkbox" disabled={r.status!=="NEW"} checked={selected.includes(r.id)} onChange={e=>setSelected(e.target.checked?[...selected,r.id]:selected.filter(id=>id!==r.id))}/></td>
          <td><b>{r.id}</b><small>{time(r.created_at)}</small></td>
          <td>{r.outlet_name}</td><td>{r.quantity} cartons</td><td>{r.partner_name||"Awaiting partner"}</td><td><Pill value={r.status}/></td>
          <td>{r.status==="NEW"&&role==="DISTRIBUTOR"?<button className="rl-button tiny" onClick={()=>update(r,"ACCEPTED")} disabled={busy}>Accept</button>:r.status==="NEW"&&isRetailer?<span className="rl-muted-note">Awaiting partner</span>:<span className="rl-muted-note">{nice(r.status)}</span>}</td>
        </tr>)}</tbody>
      </table></div>
      {requests.length===0&&<Empty title="No requests in this view" detail="Submit a replenishment request to start the workflow."/>}
    </Panel>
  </>;
}
function PartnersPage({ partners, role }: { partners:Partner[]; role:UserRole }) {
  return <><div className="rl-metric-grid"><Metric label="Connected partner profiles" value={partners.length} detail="One synthetic partner per market cluster" icon={Truck}/><Metric label="Total available stock" value={partners.reduce((s,p)=>s+p.available_stock_qty,0).toLocaleString()} detail="Units reported by demo partners" icon={Boxes} accent="orange"/><Metric label="Total delivery capacity" value={partners.reduce((s,p)=>s+p.delivery_capacity_outlets,0)} detail="Outlet capacity recorded in seed data" icon={Route} accent="gold"/><Metric label="Delivered requests" value={partners.reduce((s,p)=>s+p.delivered_requests,0)} detail="Synthetic request history" icon={PackageCheck}/></div><div className="rl-partner-grid">{partners.map(p=><article className="rl-partner-card" key={p.id}><div className="rl-partner-top"><span className="rl-partner-icon"><Truck size={20}/></span><Pill value={p.acceptance_rate_percent===null?"UNKNOWN":p.acceptance_rate_percent>=70?"READY":"CONDITIONAL"}/></div><small>{p.market_name}</small><h3>{p.name}</h3><p>SKU coverage: {p.sku_id}</p><div className="rl-partner-metrics"><div><b>{p.available_stock_qty.toLocaleString()}</b><span>Available units</span></div><div><b>{p.delivery_capacity_outlets}</b><span>Outlet capacity</span></div><div><b>{pct(p.acceptance_rate_percent)}</b><span>Acceptance</span></div><div><b>{pct(p.delivery_completion_rate_percent)}</b><span>Completion</span></div></div><div className="rl-partner-bars"><div><span>Acceptance</span><i><b style={{width:`${p.acceptance_rate_percent||0}%`}}/></i></div><div><span>Delivery completion</span><i><b style={{width:`${p.delivery_completion_rate_percent||0}%`}}/></i></div></div><small className="rl-muted-note">{p.assigned_requests} assigned · {p.delivered_requests} delivered · {p.rejected_requests} rejected</small></article>)}</div><div className="rl-info-strip"><ShieldCheck size={17}/><span>Partner rankings use the available synthetic request history. Priority allocation, rebate and incentive decisions are not activated by this prototype.</span></div></>;
}

function ExecutionPage({ role, requests, audit, update, query, setQuery, busy }: { role:UserRole; requests:RetailerRequest[]; audit:AuditEvent[]; update:(r:RetailerRequest,s:OrderStatus)=>void; query:string; setQuery:(s:string)=>void; busy:boolean }) {
  const flow:OrderStatus[]=["NEW","ACCEPTED","ALLOCATED","DISPATCHED","DELIVERED"];
  const historyFor = (requestId: string) => audit
    .filter(event => event.object_id === requestId && ["REPLENISHMENT_REQUEST_CREATED", "REPLENISHMENT_STATUS_UPDATED"].includes(event.event_type))
    .sort((a,b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime());
  return <><div className="rl-execution-flow">{flow.map((s,i)=><div key={s}><span>{String(i+1).padStart(2,"0")}</span><b>{nice(s)}</b>{i<flow.length-1&&<ArrowRight size={15}/>}</div>)}</div><Panel title={role==="DISTRIBUTOR"?"Your fulfilment queue":role==="RETAILER"?"Your order journey":"Coverage execution register"} eyebrow="REQUEST â†’ ACCEPT â†’ ALLOCATE â†’ DISPATCH â†’ RECEIVE" action={<div className="rl-search"><Search size={14}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search requests or outlets"/></div>}><div className="rl-execution-list">{requests.map(r=>{const history=historyFor(r.id);return <div className="rl-execution-row rl-execution-row--workflow" key={r.id}><div className="rl-request-symbol"><Package size={18}/></div><div className="rl-execution-main"><b>{r.outlet_name}</b><small>{r.id} Â· {r.quantity} cartons Â· {r.partner_name||"No partner assigned"}</small><div className="rl-order-timeline">{history.length?history.map(event=>{const details=event.details as Record<string,unknown>;const label=event.event_type==="REPLENISHMENT_REQUEST_CREATED"?"REQUESTED":String(details.to_status||"UPDATED");return <span key={event.id}><b>{nice(label)}</b><small>{nice(event.actor_role)} Â· {time(event.occurred_at)}</small></span>}):<span><b>{nice(r.status)}</b><small>Seeded demonstration order Â· no individual transition history</small></span>}</div></div><Pill value={r.status}/><div className="rl-step-actions">{r.status==="NEW"&&role==="DISTRIBUTOR"&&<><button onClick={()=>update(r,"ACCEPTED")} disabled={busy}>Accept</button><button className="danger" onClick={()=>update(r,"REJECTED")} disabled={busy}>Reject</button></>}{r.status==="ACCEPTED"&&role==="DISTRIBUTOR"&&<button onClick={()=>update(r,"ALLOCATED")} disabled={busy}>Allocate stock</button>}{r.status==="ALLOCATED"&&role==="DISTRIBUTOR"&&<button onClick={()=>update(r,"DISPATCHED")} disabled={busy}>Mark dispatched</button>}{r.status==="DISPATCHED"&&role==="RETAILER"&&<button onClick={()=>update(r,"DELIVERED")} disabled={busy}>Confirm receipt</button>}</div></div>})}</div>{requests.length===0&&<Empty title="No requests found" detail="New retailer replenishment requests will appear here."/>}</Panel><div className="rl-info-strip"><ShieldCheck size={17}/><span>Distributor actions stop at dispatch. Only the receiving retailer confirms delivery. Shelf availability changes only after the evidence review workflow records a qualifying stock observation.</span></div></>;
}

function AvailabilityPage({ role, data, markets, selectedMarket, setMarket, outlet, setOutlet, status, setStatus, quantity, setQuantity, reason, setReason, submit, busy, readiness }: { role:UserRole; data:MarketOutlets|null; markets:Workspace["markets"]; selectedMarket:string; setMarket:(id:string)=>void; outlet:string; setOutlet:(s:string)=>void; status:"IN_STOCK"|"OUT_OF_STOCK"|"UNKNOWN"; setStatus:(s:"IN_STOCK"|"OUT_OF_STOCK"|"UNKNOWN")=>void; quantity:string; setQuantity:(s:string)=>void; reason:string; setReason:(s:string)=>void; submit:()=>void; busy:boolean; readiness:Readiness }) {
  return <><div className="rl-grid-main"><Panel title="Submit an outlet stock observation" eyebrow={role==="RETAILER"?"RETAILER SELF-REPORT":"FIELD-VERIFIED STOCK CHECK"}><div className="rl-form-grid"><label>Market<select value={selectedMarket} onChange={e=>setMarket(e.target.value)}>{markets.map(m=><option key={m.market.id} value={m.market.id}>{m.market.name}</option>)}</select></label><label>Outlet<select value={outlet} onChange={e=>setOutlet(e.target.value)}>{data?.outlets.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label><label>Observed stock state<select value={status} onChange={e=>setStatus(e.target.value as typeof status)}><option value="IN_STOCK">Available / sellable stock present</option><option value="OUT_OF_STOCK">Confirmed unavailable</option><option value="UNKNOWN">Unable to confirm</option></select></label>{status==="IN_STOCK"&&<label>Quantity observed<input type="number" min="1" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>}<label className="full">Observation note<textarea value={reason} onChange={e=>setReason(e.target.value)} rows={3}/></label></div><div className="rl-form-actions"><span className="rl-muted-note">Evidence source: {role==="RETAILER"?"Retailer self-reported":"Field verified"} · Timestamp captured by API.</span><button className="rl-button primary" onClick={submit} disabled={busy}><CheckCircle2 size={15}/> Save observation</button></div></Panel><Panel title="Current market evidence" eyebrow="CALCULATED BY THE READINESS ENGINE"><div className="rl-readiness-stat"><span>Market status</span><Pill value={readiness.status}/></div><div className="rl-readiness-stat"><span>Fresh evidence coverage</span><b>{pct(readiness.evidence_coverage_percent)}</b></div><div className="rl-readiness-stat"><span>Verified available</span><b>{readiness.verified_in_stock_count} / {readiness.target_outlet_count}</b></div><div className="rl-readiness-stat"><span>Confirmed unavailable</span><b>{readiness.verified_out_of_stock_count}</b></div><div className="rl-readiness-stat"><span>Stale / unknown / unverified</span><b>{readiness.stale_count+readiness.unknown_count+readiness.unverified_count}</b></div><p className="rl-muted-note">Availability ratio and evidence completeness use separate denominators. Missing evidence is never silently counted as a stock-out.</p></Panel></div><Panel title="Outlet evidence" eyebrow="CURRENT SELECTED CLUSTER"><div className="rl-evidence-table">{data?.outlets.slice(0,12).map(o=><div key={o.id}><span className={`rl-state-dot ${o.state.toLowerCase()}`}/><b>{o.name}</b><Pill value={o.state}/><small>{o.quantity??"—"} units · {time(o.observed_at)}</small></div>)}</div></Panel></>;
}

function FieldPage({ outlets, allOutlets, selectedMarket, setMarket, markets, stockOutlet, setStockOutlet, submit, busy }: { outlets:MarketOutlets["outlets"]; allOutlets:MarketOutlets["outlets"]; selectedMarket:string; setMarket:(id:string)=>void; markets:Workspace["markets"]; stockOutlet:string; setStockOutlet:(s:string)=>void; submit:()=>void; busy:boolean }) {
  const tasks=outlets.filter(o=>o.state!=="IN_STOCK").slice(0,10);
  return <><Panel title="Your assigned market" eyebrow="MOBILE FIELD COMPANION"><div className="rl-field-market"><div><small>SELECTED MARKET</small><h2>{markets.find(m=>m.market.id===selectedMarket)?.market.name}</h2><p>Visit outlets with unavailable, unknown or stale product evidence.</p><select value={selectedMarket} onChange={e=>setMarket(e.target.value)}>{markets.map(m=><option key={m.market.id} value={m.market.id}>{m.market.name}</option>)}</select></div><div className="rl-field-summary"><strong>{tasks.length}</strong><span>priority checks<br/>in this view</span></div></div></Panel><Panel title="Priority outlet tasks" eyebrow="VISIT / CONFIRM / SUBMIT">{tasks.map(o=><button className={`rl-field-task ${stockOutlet===o.id?"selected":""}`} key={o.id} onClick={()=>setStockOutlet(o.id)}><span className="rl-task-number">{String(allOutlets.findIndex(v=>v.id===o.id)+1).padStart(2,"0")}</span><span><b>{o.name}</b><small>{o.id} · {nice(o.state)} · {o.reason}</small></span><Pill value={o.state}/><ArrowRight size={15}/></button>)}{tasks.length===0&&<Empty title="No outstanding checks" detail="All outlets in this market have fresh positive stock evidence."/>}<div className="rl-form-actions"><span className="rl-muted-note">Selected: {allOutlets.find(o=>o.id===stockOutlet)?.name||stockOutlet}</span><button className="rl-button primary" onClick={submit} disabled={busy}><PackageCheck size={15}/> Submit stock check</button></div></Panel><div className="rl-info-strip"><Zap size={17}/><span>Low-connectivity field capture is part of the planned pilot experience. This prototype currently submits online to the demo API; offline queue and sync are not implemented.</span></div></>;
}

function RetailPage({ session, requests, outlets, selectedMarket, setMarket, markets, outlet, setOutlet, quantity, setQuantity, create, update, busy, onEvidenceChange }: { session:Session; requests:RetailerRequest[]; outlets:MarketOutlets["outlets"]; selectedMarket:string; setMarket:(id:string)=>void; markets:Workspace["markets"]; outlet:string; setOutlet:(s:string)=>void; quantity:string; setQuantity:(s:string)=>void; create:()=>void; update:(r:RetailerRequest,s:OrderStatus)=>void; busy:boolean; onEvidenceChange:()=>void }) {
  const mine=requests.filter(r=>r.outlet_id===outlet);
  return <><div className="rl-retail-welcome"><div><small>WELCOME TO YOUR RETAIL DESK</small><h2>{session.name.split(" ")[0]}, keep your shelves ready.</h2><p>Request participating products, see your order progress and confirm what arrives at your shop.</p></div><span><Store size={29}/></span></div><div className="rl-grid-main"><Panel title="Request stock" eyebrow="QUICK REPLENISHMENT"><div className="rl-form-grid"><label>Market<select value={selectedMarket} onChange={e=>setMarket(e.target.value)}>{markets.map(m=><option key={m.market.id} value={m.market.id}>{m.market.name}</option>)}</select></label><label>Your shop<select value={outlet} onChange={e=>setOutlet(e.target.value)}>{outlets.map(o=><option value={o.id} key={o.id}>{o.name}</option>)}</select></label><label>Product<strong className="rl-static-field">{"Gino Tomato Mix Classic · 50g"}</strong></label><label>Quantity (cartons)<input type="number" min="1" max="500" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label></div><button className="rl-button primary" onClick={create} disabled={busy}><ShoppingBasket size={15}/> Request replenishment</button></Panel><Panel title="Your order activity" eyebrow="MY REPLENISHMENT HISTORY">{mine.length?mine.map(r=><div className="rl-order-card" key={r.id}><div><b>{r.quantity} cartons</b><small>{r.id} · {time(r.created_at)}</small></div><Pill value={r.status}/>{r.status==="DISPATCHED"&&<button className="rl-button tiny" onClick={()=>update(r,"DELIVERED")} disabled={busy}>Confirm receipt</button>}</div>):<Empty title="No orders for this shop yet" detail="Submit your first replenishment request to start building your order history."/>}</Panel></div><PhotoEvidencePanel role="RETAILER" marketId={selectedMarket} outletId={outlet} actorId={session.email || session.name} deliveredRequests={mine.filter(r=>r.status==="DELIVERED")} requireDeliveredOrder onChange={onEvidenceChange}/><div className="rl-info-strip"><ShieldCheck size={17}/><span>Your retailer profile is simulated for this demonstration. Shelf photos are attached to a delivered demo order; retailer identity and order history remain synthetic.</span></div></>;
}

function InsightsPage({ workspace, markets, partners, requests, audit, nextWave }: { workspace:Workspace; markets:Workspace["markets"]; partners:Partner[]; requests:RetailerRequest[]; audit:AuditEvent[]; nextWave:NextWave|null }) {
  const total=markets.reduce((s,m)=>s+m.readiness.target_outlet_count,0); const inStock=markets.reduce((s,m)=>s+m.readiness.verified_in_stock_count,0); const unknown=markets.reduce((s,m)=>s+m.readiness.unknown_count+m.readiness.stale_count+m.readiness.unverified_count,0); const delivered=requests.filter(r=>r.status==="DELIVERED").length; const due=requests.filter(r=>["ACCEPTED","ALLOCATED","DISPATCHED","DELIVERED"].includes(r.status)).length;
  return <><div className="rl-metric-grid"><Metric label="Verified outlet coverage" value={pct(total?inStock/total*100:0)} detail={`${inStock} currently verified in stock / ${total} targets`} icon={Store}/><Metric label="Evidence requiring refresh" value={unknown} detail="Unknown, stale or unverified states" icon={Clock3} accent="gold"/><Metric label="Request fulfilment" value={pct(due?delivered/due*100:0)} detail={`${delivered} delivered / ${due} accepted or later`} icon={PackageCheck} accent="orange"/><Metric label="Audit events" value={audit.length} detail="Recorded demo actions" icon={ShieldCheck}/></div><div className="rl-grid-main"><Panel title="Market performance" eyebrow="OUTLET-SKU COVERAGE"><div className="rl-performance-list">{markets.map(m=><div key={m.market.id}><div><b>{m.market.name}</b><span>{m.readiness.verified_in_stock_count} / {m.readiness.target_outlet_count} verified</span></div><i><b style={{width:`${Math.min(100,m.readiness.target_outlet_count?m.readiness.verified_in_stock_count/m.readiness.target_outlet_count*100:0)}%`}}/></i><small>{pct(m.readiness.availability_percent)} among valid checks · {nice(m.readiness.status)}</small></div>)}</div></Panel><Panel title="Partner execution" eyebrow="OBSERVED REQUEST HISTORY">{partners.map(p=><div className="rl-readiness-stat" key={p.id}><span>{p.name}</span><b>{pct(p.delivery_completion_rate_percent)}</b></div>)}</Panel></div><Panel title="Performance definitions" eyebrow="MEASUREMENT RULES"><div className="rl-definition-grid"><div><b>Verified outlet coverage</b><span>Fresh, qualifying in-stock outlets ÷ target outlets.</span></div><div><b>On-shelf availability</b><span>Valid checks confirming sellable stock ÷ all valid stock checks.</span></div><div><b>Fulfilment rate</b><span>Delivered requests ÷ accepted or later-stage requests in this synthetic view.</span></div><div><b>Cost-to-serve</b><span>Recorded distribution/service cost ÷ successfully served outlets or units. Not yet instrumented in live API records.</span></div></div><div className="rl-info-strip"><CircleAlert size={16}/><span>These are prototype calculations over synthetic records. Repeat-order attribution, stock-out days and actual partner costs require persistent transaction and time-series data.</span></div></Panel><Panel title="Next market decision" eyebrow="CURRENT MODEL OUTPUT"><b>{nextWave?.decision}</b><p>{nextWave?.explanation}</p></Panel></>;
}

function ConnectionsPage({ preview, onFile }: { preview:{name:string;rows:number;headers:string[]}|null; onFile:(file?:File)=>void }) {
  return <><div className="rl-grid-main"><Panel title="Bring your existing operating data" eyebrow="CSV / XLSX SOURCE READINESS"><p className="rl-muted-paragraph">Reachline is designed to connect approved outlet masters, SKU catalogues, distributor stock, secondary sales, order and delivery records. This screen currently provides a local CSV structure preview; it does not import data into the backend.</p><label className="rl-upload-zone"><CloudUpload size={27}/><b>Preview a CSV file</b><span>Inspect headers and row count before mapping. CSV only in this prototype.</span><input type="file" accept=".csv,text/csv" onChange={e=>onFile(e.target.files?.[0])}/></label>{preview&&<div className="rl-file-preview"><FileSpreadsheet size={20}/><div><b>{preview.name}</b><small>{preview.rows} data rows · {preview.headers.length} columns</small><span>{preview.headers.join(" · ")}</span></div></div>}</Panel><Panel title="Required data contracts" eyebrow="SOURCE MAPPING"><div className="rl-data-contract">{[["Outlet master","Outlet ID · name · market · channel · coordinates · source"],["SKU catalogue","SKU ID · brand · product · pack size · active status"],["Partner directory","Partner ID · territory · eligible SKUs · stock · service capacity"],["Order / delivery","Order ID · outlet · SKU · quantity · status · due and delivered times"],["Shelf evidence","Outlet · SKU · status · observed time · source · confidence"]].map(([a,b])=><div key={a}><b>{a}</b><span>{b}</span><Pill value="UNKNOWN"/></div>)}</div></Panel></div><div className="rl-info-strip"><ShieldCheck size={17}/><span>Live SAP/ERP/SFA/DMS connectors, governed mapping, duplicate resolution and persistent import jobs are not part of this demo API. The current file preview stays in your browser and is not uploaded.</span></div></>;
}

function AuditPage({ events }: { events:AuditEvent[] }) {
  return <Panel title="Recorded actions and decisions" eyebrow="AUDIT TRAIL / EVENT HISTORY" action={<span className="rl-chip">{events.length} events</span>}><div className="rl-audit-list">{events.length?events.slice().reverse().map(e=><div className="rl-audit-item" key={e.id}><span className="rl-audit-mark"><FileCheck2 size={16}/></span><div><b>{nice(e.event_type)}</b><p>{e.reason}</p><small>{e.object_type} · {e.object_id} · {e.actor_id} / {nice(e.actor_role)}</small></div><time>{time(e.occurred_at)}</time></div>):<Empty title="No events recorded" detail="Evidence submissions, request changes and approvals appear here."/>}</div></Panel>;
}
