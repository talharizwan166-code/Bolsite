"use client";

import { useContext } from "react";
import { SiteButton, tint } from "../primitives";
import { EditorMarksContext } from "../interaction";
import type { SiteText } from "../site-words";

const fieldStyle = {
  background: "var(--site-bg)",
  border: "1px solid color-mix(in oklab, var(--site-text) 14%, transparent)",
  borderRadius: "calc(var(--site-radius-card) * 0.6)",
  color: "var(--site-text)",
} as const;

/**
 * The contact form (a small client island, so the rest of a published page can stay server-rendered).
 * In the editor it never submits. On a published page and in exported HTML it falls back to opening the
 * visitor's mail app (mailto:); Prompt 11.1 replaces that with BolSite's submissions API.
 */
export function ContactForm({ email, text }: { email?: string; text: SiteText }) {
  const inEditor = useContext(EditorMarksContext);
  return (
    <form
      className="grid gap-4 p-6 @3xl:p-8"
      style={tint}
      action={`mailto:${email ?? ""}`}
      method="post"
      encType="text/plain"
      onSubmit={inEditor ? (e) => e.preventDefault() : undefined}
    >
      <div className="grid gap-4 @xl:grid-cols-2">
        <input name="name" aria-label={text.yourName} placeholder={text.yourName} className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
        <input name="email" aria-label={text.email} type="email" placeholder={text.email} className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
      </div>
      <textarea name="message" aria-label={text.message} placeholder={text.message} rows={5} className="resize-none px-4 py-3 text-sm outline-none" style={fieldStyle} />
      <SiteButton type="submit" className="justify-self-start">
        {text.send}
      </SiteButton>
    </form>
  );
}
