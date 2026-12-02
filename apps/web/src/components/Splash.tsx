"use client";

import { useEffect, useState } from "react";
import { Brand } from "@/components/Brand";

export function Splash({ onDone }: { onDone: () => void }) {
  const [progress, setProgress] = useState(10);
  useEffect(() => {
    const started = Date.now();
    const duration = 1180;
    let frame = 0;
    const tick = () => {
      const elapsed = Date.now() - started;
      setProgress(Math.min(100, Math.round(10 + elapsed / duration * 90)));
      if (elapsed >= duration) {
        window.cancelAnimationFrame(frame);
        onDone();
      } else frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [onDone]);

  return (
    <div className="splash-screen" role="status" aria-label="Loading Reachline">
      <div className="splash-orbit splash-orbit--one" />
      <div className="splash-orbit splash-orbit--two" />
      <div className="splash-core">
        <Brand />
        <div className="splash-route">
          <svg viewBox="0 0 520 100" aria-hidden="true">
            <path className="splash-route-base" d="M18 52H120L172 20H286L342 76H500" />
            <path className="splash-route-progress" d="M18 52H120L172 20H286L342 76H500" />
            <circle cx="18" cy="52" r="6" className="splash-node splash-node--one" />
            <circle cx="172" cy="20" r="7" className="splash-node splash-node--two" />
            <circle cx="342" cy="76" r="7" className="splash-node splash-node--three" />
            <path d="M477 34H500V70H477" className="splash-shelf" />
          </svg>
        </div>
        <p>Connecting market opportunity to retail availability.</p>
        <div className="splash-progress"><span style={{ width: `${progress}%` }} /></div>
      </div>
      <button className="splash-skip" onClick={onDone}>Skip intro</button>
    </div>
  );
}
