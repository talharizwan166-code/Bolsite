"use client";

import { useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

/** Length of the shared start of two strings, so a typewriter only retypes what changed. */
export function commonPrefix(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

/**
 * Text that types itself in when its value changes (never on first render, never with reduced motion).
 * `field` marks the element for click-to-select (e.g. "heading", "items.2.name").
 * Renders plain text on the server, so static export gets the full string.
 */
export function Typed({ text, field }: { text: string; field?: string }) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState<string | null>(null); // null = full text
  const prev = useRef(text);

  useEffect(() => {
    const from = prev.current;
    if (from === text) return;
    prev.current = text;
    if (reduceMotion) return;
    const keep = commonPrefix(from, text);
    const total = text.length - keep;
    if (total <= 0) return;
    const duration = Math.min(700, Math.max(220, total * 22));
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const n = keep + Math.round(total * Math.min(1, (now - t0) / duration));
      setShown(n >= text.length ? null : text.slice(0, n));
      if (n < text.length) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      setShown(null);
    };
  }, [text, reduceMotion]);

  return (
    <span data-field={field}>
      {shown ?? text}
      {shown !== null && <span className="typed-caret" aria-hidden />}
    </span>
  );
}
