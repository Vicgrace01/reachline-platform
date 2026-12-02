"use client";

import { useCallback, useEffect, useState } from "react";
import { LandingPage } from "@/components/LandingPage";
import { Splash } from "@/components/Splash";

export default function HomePage() {
  const [showSplash, setShowSplash] = useState(false);
  const [checked, setChecked] = useState(false);
  const finish = useCallback(() => {
    sessionStorage.setItem("reachline-splash-seen", "1");
    setShowSplash(false);
  }, []);
  useEffect(() => {
    const seen = sessionStorage.getItem("reachline-splash-seen");
    setShowSplash(!seen);
    setChecked(true);
  }, []);
  if (!checked) return <div className="splash-screen"><div className="splash-core"><span className="brand-word">REACH<span>LINE</span><i>.</i></span></div></div>;
  return <>{showSplash && <Splash onDone={finish} />}<LandingPage /></>;
}
