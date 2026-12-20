"use client";

import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef } from "react";

export const FLASH_SECONDS = 1.2;

/**
 * A soft glowing outline over a section that plays for 1.2 s whenever `signature` changes
 * (not on mount). Opacity-only animation, so it stays on the compositor (60 fps).
 */
export function ChangeFlash({ signature }: { signature: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduceMotion = useReducedMotion();
  const last = useRef(signature);

  useEffect(() => {
    const el = ref.current;
    if (last.current === signature || !el) return;
    last.current = signature;
    el.setAttribute("data-flashed", String(Date.now())); // test hook
    const controls = animate(
      el,
      { opacity: reduceMotion ? [0, 0.6, 0] : [0, 1, 1, 0] },
      reduceMotion ? { duration: 0.6 } : { duration: FLASH_SECONDS, times: [0, 0.12, 0.6, 1], ease: "easeOut" },
    );
    return () => controls.stop();
  }, [signature, reduceMotion]);

  return <span ref={ref} aria-hidden data-change-flash className="section-flash pointer-events-none absolute inset-0 z-10 opacity-0" />;
}
