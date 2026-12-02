"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Building2, ClipboardCheck, Factory, MapPinned, Store, Truck } from "lucide-react";
import { Brand } from "@/components/Brand";
import type { UserRole } from "@/lib/types";

const roles: { id: UserRole; label: string; detail: string; icon: typeof Factory }[] = [
  { id: "MANUFACTURER", label: "Manufacturer", detail: "Market coverage, missions and approvals", icon: Factory },
  { id: "DISTRIBUTOR", label: "Distributor", detail: "Demand, stock and fulfilment", icon: Truck },
  { id: "FIELD", label: "Field representative", detail: "Outlet visits and stock verification", icon: MapPinned },
  { id: "RETAILER", label: "Retailer", detail: "Replenishment and order tracking", icon: Store },
  { id: "ANALYST", label: "Analyst / reviewer", detail: "Evidence, performance and audit", icon: ClipboardCheck },
];

export default function LoginPage() {
  const router = useRouter();
  const [role, setRole] = useState<UserRole>("MANUFACTURER");
  const [name, setName] = useState("Victor Nwaruwe");
  const [email, setEmail] = useState("manager@reachline.demo");
  const [error, setError] = useState("");
  function enter() {
    if (!name.trim() || !email.trim()) { setError("Enter a name and email to label this demonstration session."); return; }
    sessionStorage.setItem("reachline-demo-session", JSON.stringify({ role, name: name.trim(), email: email.trim(), mode: "DEMO" }));
    router.push("/workspace");
  }
  return (
    <main className="auth-shell">
      <aside className="auth-story">
        <Brand dark />
        <div className="auth-story-copy">
          <div className="section-kicker">ROLE-AWARE PRODUCT EXPERIENCE</div>
          <h1>One coverage mission.<br /><em>Every role has a clear part.</em></h1>
          <p>Explore Reachline as a manufacturer, distributor, field representative or retailer. Each workspace is focused on the actions that role needs to complete.</p>
        </div>
        <div className="auth-story-bottom">REACHLINE / ADAPTIVE COVERAGE ORCHESTRATION</div>
      </aside>
      <section className="auth-form-side">
        <div className="auth-card">
          <Link href="/" className="back-link"><ArrowLeft size={14} /> Back to Reachline</Link>
          <div className="section-tag">ENTER THE WORKSPACE</div>
          <h2>Choose your workspace.</h2>
          <p>This build uses a role-based demonstration session. It is not connected to production identity or GBfoods accounts.</p>
          <label className="form-label" htmlFor="demo-name">Your name</label>
          <input id="demo-name" className="field-input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter your name" />
          <label className="form-label" htmlFor="demo-email">Work email / demo identity</label>
          <input id="demo-email" className="field-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" type="email" />
          <label className="form-label">Select a role</label>
          <div className="role-grid">
            {roles.map(({ id, label, detail, icon: Icon }) => (
              <button key={id} className={`role-option ${role === id ? "active" : ""}`} onClick={() => setRole(id)} type="button">
                <Icon size={18} /><span><b>{label}</b><small>{detail}</small></span>
              </button>
            ))}
          </div>
          {error && <div className="auth-error">{error}</div>}
          <button className="button button--orange" onClick={enter}>Continue to workspace <Building2 size={16} /></button>
          <p className="auth-footnote">Prototype access only · Demo data is synthetic · Session ends when you sign out.</p>
        </div>
      </section>
    </main>
  );
}
