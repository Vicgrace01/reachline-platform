"use client";

import { useEffect, useState } from "react";
import { BrandGlyph } from "@/components/BrandMark";

export function SplashScreen() {
  const [visible, setVisible] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("reachline:visited")) return;
      sessionStorage.setItem("reachline:visited", "1");
    } catch {
      // The splash remains a visual enhancement when session storage is unavailable.
    }
    setVisible(true);
    const exitTimer = window.setTimeout(() => setLeaving(true), 1050);
    const hideTimer = window.setTimeout(() => setVisible(false), 1500);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;
  return (
    <div className={`splash-screen ${leaving ? "splash-screen--leaving" : ""}`} aria-label="Loading Reachline">
      <div className="splash-orbit splash-orbit--one" />
      <div className="splash-orbit splash-orbit--two" />
      <div className="splash-content">
        <div className="splash-mark"><BrandGlyph size={78} /></div>
        <div className="splash-name">reachline<span>.</span></div>
        <div className="splash-caption">Launch demand. Confirm availability. Grow distribution.</div>
        <div className="splash-progress"><span /></div>
      </div>
    </div>
  );
}
