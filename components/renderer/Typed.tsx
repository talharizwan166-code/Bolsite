"use client";

import { useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { EditorMarksContext, useFieldState } from "./interaction";

/**
 * prefers-reduced-motion, without framer-motion: Typed is a client island on published pages, and importing
 * framer there would ship ~200 KB of JavaScript for a feature that only runs in the editor.
 */
const REDUCED = "(prefers-reduced-motion: reduce)";
function subscribeReduced(onChange: () => void) {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => false);
}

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
  const { selected, editing, interaction } = useFieldState(field);
  const marks = useContext(EditorMarksContext);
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

  if (editing && interaction) return <InlineEditor text={text} field={field!} onCommit={interaction.onCommit} onCancel={interaction.onCancel} />;

  return (
    <span data-field={marks ? field : undefined} data-selected={selected ? "" : undefined}>
      {shown ?? text}
      {shown !== null && <span className="typed-caret" aria-hidden />}
    </span>
  );
}

/**
 * Inline text editing (double-click in the editor). A fresh contentEditable element that React renders once and
 * never updates while typing; Enter or blur saves (through an undoable operation), Escape cancels.
 */
function InlineEditor({ text, field, onCommit, onCancel }: { text: string; field: string; onCommit: (t: string) => void; onCancel: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const done = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
  }, []);
  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const value = (ref.current?.textContent ?? "").replace(/\s+/g, " ").trim();
    if (save && value && value !== text) onCommit(value);
    else onCancel();
  };
  return (
    <span
      ref={ref}
      data-field={field}
      data-editing=""
      role="textbox"
      aria-label="Edit text"
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          finish(true);
        } else if (e.key === "Escape") {
          e.preventDefault();
          finish(false);
        }
      }}
      onBlur={() => finish(true)}
      onClick={(e) => e.stopPropagation()}
    >
      {text}
    </span>
  );
}
