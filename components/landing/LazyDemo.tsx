"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

/** Same size and frame as the demo, shown until it loads, so nothing shifts. */
function DemoPoster() {
  return (
    <div className="overflow-hidden rounded-2xl border bg-sidebar shadow-[0_40px_120px_-40px_rgba(124,58,237,0.45)]" aria-hidden>
      <div className="flex h-9 items-center gap-1.5 border-b px-3">
        <span className="size-2.5 rounded-full bg-[#ff5f57]/90" />
        <span className="size-2.5 rounded-full bg-[#febc2e]/90" />
        <span className="size-2.5 rounded-full bg-[#28c840]/90" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr]">
        <div className="h-[150px] border-b sm:h-auto sm:border-r sm:border-b-0" />
        <div className="grid h-[300px] place-items-center bg-white text-lg font-semibold text-zinc-500 sm:h-[380px]">Describe your website…</div>
      </div>
    </div>
  );
}

const DemoPlayer = dynamic(() => import("./DemoPlayer").then((m) => m.DemoPlayer), { ssr: false, loading: DemoPoster });

/**
 * The hero demo pulls in the site renderer and Framer Motion, so it loads once the browser is idle after the
 * first paint, keeping the landing page fast. Until then a static poster holds its place.
 */
export function LazyDemo() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const start = () => setReady(true);
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(start, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(start, 1200);
    return () => clearTimeout(t);
  }, []);
  return ready ? <DemoPlayer /> : <DemoPoster />;
}
