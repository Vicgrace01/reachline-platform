"use client";

import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Boxes, CheckCircle2, ChevronRight, CircleDot, Factory, Layers3, MapPinned, PackageCheck, Route, ShoppingBasket, Sparkles, Store, Truck, Waypoints } from "lucide-react";
import { useState } from "react";
import { Brand } from "@/components/Brand";

function CoverageEngineVisual() {
  const pins = [
    [108, 113, "available"], [153, 78, "unknown"], [208, 134, "gap"], [254, 97, "available"],
    [302, 154, "gap"], [344, 104, "available"], [388, 66, "unknown"], [428, 142, "available"],
    [473, 99, "gap"], [523, 151, "available"], [562, 94, "available"], [590, 183, "unknown"],
  ] as const;
  return (
    <div className="coverage-visual">
      <div className="visual-topline"><span><i className="live-dot" /> COVERAGE ENGINE / LIVE PREVIEW</span><span>MARKET CLUSTER 03 <b>•</b> LAGOS</span></div>
      <div className="visual-map">
        <div className="map-grid" />
        <svg className="map-geometry" viewBox="0 0 650 250" preserveAspectRatio="none" aria-hidden="true">
          <path d="M-20 40C80 88 109 23 197 66S325 50 405 80 533 24 675 60" />
          <path d="M-20 182C70 144 140 210 232 168S355 217 438 172 545 224 675 176" />
          <path d="M58 -10C105 58 72 116 131 263M270 -10C238 60 301 116 273 263M484 -10C442 70 510 150 461 263" />
          <path d="M-20 111C102 90 178 135 287 114S460 96 675 126" />
          <path className="map-route map-route--one" d="M68 177C137 120 170 121 227 100S328 84 378 119 475 134 571 84" />
          <path className="map-route map-route--two" d="M68 177C143 193 181 195 248 171S389 170 445 184 516 166 571 84" />
        </svg>
        {pins.map(([x, y, state], i) => <span key={i} className={`map-pin map-pin--${state}`} style={{ left: `${x / 650 * 100}%`, top: `${y / 250 * 100}%` }}><i /></span>)}
        <div className="map-warehouse"><Factory size={15} /><span>Partner stock</span></div>
        <div className="map-cluster-label"><span>42</span><small>target outlets</small></div>
        <div className="map-legend"><span><i className="legend-green" /> Verified</span><span><i className="legend-orange" /> Coverage gap</span><span><i className="legend-grey" /> Unknown</span></div>
        <div className="map-coordinate">6.52°N &nbsp; 3.38°E <b>·</b> SYNTHETIC MAP VIEW</div>
      </div>
      <div className="visual-flow">
        <div className="flow-node"><span className="flow-icon flow-icon--market"><Store size={16} /></span><div><b>Retail demand</b><small>42 outlet universe</small></div></div>
        <ArrowRight size={18} className="flow-arrow" />
        <div className="flow-node"><span className="flow-icon flow-icon--engine"><Waypoints size={17} /></span><div><b>Adaptive engine</b><small>3 coverage paths</small></div></div>
        <ArrowRight size={18} className="flow-arrow" />
        <div className="flow-node"><span className="flow-icon flow-icon--shelf"><PackageCheck size={17} /></span><div><b>Shelf evidence</b><small>Verified outcome</small></div></div>
      </div>
      <div className="visual-insight"><div className="insight-mark"><Sparkles size={15} /></div><div><b>A coverage decision is ready to review</b><small>Demand pooled across 3 nearby outlets · partner capacity checked</small></div><span className="insight-pill">REVIEW</span></div>
    </div>
  );
}

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <main className="landing">
      <header className="site-header shell">
        <Brand />
        <nav className={`site-nav ${menuOpen ? "site-nav--open" : ""}`}>
          <a href="#platform" onClick={() => setMenuOpen(false)}>Platform</a>
          <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
          <a href="#network" onClick={() => setMenuOpen(false)}>Participants</a>
          <a href="#outcomes" onClick={() => setMenuOpen(false)}>Outcomes</a>
        </nav>
        <div className="header-actions">
          <Link href="/login" className="text-link">Sign in</Link>
          <Link href="/demo" className="button button--dark button--small">Explore Reachline <ArrowUpRight size={15} /></Link>
        </div>
        <button className="mobile-menu" aria-label="Toggle menu" onClick={() => setMenuOpen(!menuOpen)}><span /><span /></button>
      </header>

      <section className="hero shell" id="platform">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> ROUTE-TO-MARKET INTELLIGENCE FOR FMCG</div>
          <h1>Products should reach <em>the outlets</em> that need them.</h1>
          <p className="hero-description">Reachline is an Adaptive Route-to-Market platform for FMCG manufacturers. It turns market objectives into coordinated coverage missions—connecting outlet demand, distribution partners, field execution and verified product availability.</p>
          <div className="hero-actions">
            <Link href="/demo" className="button button--orange">Explore the product <ArrowRight size={17} /></Link>
            <Link href="/login" className="button button--outline">Enter workspace <ArrowUpRight size={16} /></Link>
            <Link href="/judges" className="button button--dark">Interactive judge room <ArrowRight size={16} /></Link>
          </div>
          <div className="hero-proof"><span><CheckCircle2 size={15} /> Manufacturer-led</span><span><CheckCircle2 size={15} /> Open-partner</span><span><CheckCircle2 size={15} /> Evidence-driven</span></div>
        </div>
        <div className="hero-art"><CoverageEngineVisual /></div>
        <div className="hero-footnote"><span>01 / THE PRODUCT</span><span>ADAPTIVE COVERAGE ORCHESTRATION</span></div>
      </section>

      <section className="stat-ribbon">
        <div className="shell stat-ribbon-inner">
          <div><span className="stat-ribbon-icon"><MapPinned size={19} /></span><b>Find coverage gaps</b><small>Understand the outlet universe</small></div>
          <div><span className="stat-ribbon-icon"><Waypoints size={19} /></span><b>Choose viable paths</b><small>Match demand to channel capacity</small></div>
          <div><span className="stat-ribbon-icon"><Route size={19} /></span><b>Coordinate execution</b><small>Turn decisions into owned actions</small></div>
          <div><span className="stat-ribbon-icon"><PackageCheck size={19} /></span><b>Verify availability</b><small>Close the loop with evidence</small></div>
        </div>
      </section>

      <section className="story-section shell" id="how-it-works">
        <div className="section-kicker">02 / HOW REACHLINE WORKS</div>
        <div className="story-heading"><h2>Not another way to move boxes.<br /><em>A better way to reach retail.</em></h2><p>One market objective becomes a shared Coverage Mission. Every participant sees the action they own, and the manufacturer sees whether the product became available.</p></div>
        <div className="story-loop">
          <div className="story-loop-line" />
          <div className="story-step"><span>01</span><i><MapPinned size={20} /></i><b>Plan</b><small>Define product, market and outcome.</small></div>
          <div className="story-step"><span>02</span><i><Store size={20} /></i><b>Map</b><small>Find target outlets and unmet demand.</small></div>
          <div className="story-step"><span>03</span><i><Waypoints size={20} /></i><b>Match</b><small>Select a feasible coverage path.</small></div>
          <div className="story-step"><span>04</span><i><Truck size={20} /></i><b>Execute</b><small>Assign partners and field actions.</small></div>
          <div className="story-step"><span>05</span><i><PackageCheck size={20} /></i><b>Verify</b><small>Confirm availability at retail.</small></div>
          <div className="story-step"><span>06</span><i><ArrowUpRight size={20} /></i><b>Improve</b><small>Use results to shape the next move.</small></div>
        </div>
      </section>

      <section className="paths-section" id="network">
        <div className="shell paths-shell">
          <div className="section-kicker">03 / ADAPTIVE COVERAGE</div>
          <div className="paths-heading"><h2>Different markets.<br /><em>Different ways to reach them.</em></h2><p>Reachline does not force one distribution model on every outlet. It evaluates the conditions and recommends a suitable path.</p></div>
          <div className="paths-layout">
            <div className="path-main path-main--pool"><div className="path-index">PATH A / DENSE RETAIL</div><div className="path-icon"><ShoppingBasket size={24} /></div><h3>Pool compatible demand.</h3><p>Group nearby small replenishment requests, check stock and capacity, then compare individual drops with a consolidated route.</p><div className="path-diagram"><span>Outlet 01</span><span>Outlet 02</span><span>Outlet 03</span><i><ArrowDownRight size={19} /></i><b>One pooled mission</b></div></div>
            <div className="path-stack"><div className="path-card path-card--expand"><div className="path-index">PATH B / UNDERSERVED MARKET</div><span className="path-icon"><Waypoints size={21} /></span><h3>Expand the channel.</h3><p>Qualify another wholesaler or sub-distributor when the existing route cannot adequately serve the target area.</p><span className="path-card-link">Partner options <ChevronRight size={14} /></span></div><div className="path-card path-card--credit"><div className="path-index">PATH C / PURCHASING CONSTRAINT</div><span className="path-icon"><Boxes size={21} /></span><h3>Enable a finance referral.</h3><p>Identify a retailer's purchasing-capacity barrier and prepare a consented evidence referral to an authorised finance partner.</p><span className="path-card-link">Consented referral <ChevronRight size={14} /></span></div></div>
          </div>
          <div className="paths-note"><span className="note-mark"><CheckCircle2 size={16} /></span><p><b>Existing relationships stay open.</b> Reachline coordinates approved partners; it does not require retailer exclusivity, own inventory or operate a delivery fleet.</p></div>
        </div>
      </section>

      <section className="participants-section shell" id="outcomes">
        <div className="section-kicker">04 / ONE CONNECTED OPERATING MODEL</div>
        <div className="participants-heading"><h2>Different people.<br /><em>Connected responsibilities.</em></h2><p>Each participant gets a focused experience, while every activity contributes to the same Coverage Mission.</p></div>
        <div className="participant-rail">
          <div className="participant"><span className="participant-icon participant-icon--maker"><Factory size={20} /></span><div><b>Manufacturer</b><small>Sets objectives and approves coverage decisions.</small></div></div>
          <div className="participant"><span className="participant-icon participant-icon--partner"><Truck size={20} /></span><div><b>Distributor</b><small>Confirms stock, accepts and fulfils assignments.</small></div></div>
          <div className="participant"><span className="participant-icon participant-icon--field"><MapPinned size={20} /></span><div><b>Field team</b><small>Verifies outlets and captures execution evidence.</small></div></div>
          <div className="participant"><span className="participant-icon participant-icon--retail"><Store size={20} /></span><div><b>Retailer</b><small>Requests replenishment and confirms receipt.</small></div></div>
        </div>
        <div className="outcome-band"><div><span className="outcome-big">One</span><b>Coverage Mission</b><small>Shared objective and evidence trail</small></div><div className="outcome-arrow"><ArrowRight /></div><div><span className="outcome-big">Many</span><b>Adaptive paths</b><small>Matched to market conditions</small></div><div className="outcome-arrow"><ArrowRight /></div><div><span className="outcome-big">One</span><b>Retail outcome</b><small>Availability that can be verified</small></div></div>
      </section>

      <section className="landing-cta shell">
        <div className="cta-orbit" />
        <div className="section-kicker">05 / SEE THE PRODUCT IN ACTION</div>
        <h2>From the coverage decision<br />to the <em>verified shelf.</em></h2>
        <p>Explore a guided Gino coverage scenario, inspect the evidence, and see how a market decision becomes coordinated execution.</p>
        <div className="hero-actions"><Link href="/demo" className="button button--orange">Start guided product tour <ArrowRight size={17} /></Link><Link href="/login" className="button button--outline">Sign in to workspace <ArrowUpRight size={16} /></Link></div>
        <div className="cta-bottom"><Brand /><span>#BUILDFORGBNAIJA · ROUTE-TO-MARKET</span></div>
      </section>
      <footer className="site-footer shell"><span>© 2026 Reachline · Product prototype</span><span>Built for the #BuildforGBNaija Innovation Hackathon</span><a href="#">Back to top ↑</a></footer>
    </main>
  );
}
