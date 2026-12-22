"use client";

import { useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { HONEYPOT_FIELD, STARTED_FIELD, type SubmissionError } from "@/lib/submission-schema";
import { SiteButton, tint } from "../primitives";
import { EditorMarksContext, FormEndpointContext } from "../interaction";
import type { SiteText } from "../site-words";

const fieldStyle = {
  background: "var(--site-bg)",
  border: "1px solid color-mix(in oklab, var(--site-text) 14%, transparent)",
  borderRadius: "calc(var(--site-radius-card) * 0.6)",
  color: "var(--site-text)",
} as const;

const ERROR_TEXT: Record<SubmissionError, keyof SiteText> = {
  invalid: "errorInvalid",
  emailOrPhone: "errorEmailOrPhone",
  rateLimited: "errorRateLimited",
  notPublished: "errorNotPublished",
  server: "errorServer",
  slotTaken: "errorSlotTaken",
  unavailable: "errorUnavailable",
};

type State = { status: "idle" | "sending" | "sent" } | { status: "error"; error: SubmissionError };

/**
 * The contact form, a small client island (the rest of a published page stays server-rendered).
 * - Editor: never submits.
 * - Published page: posts to BolSite's submissions API with fetch (sending / sent / error, in the site's language);
 *   without JavaScript it is a normal form POST that redirects back with ?sent=1.
 * - Exported HTML: posts to the live API if the project is published, otherwise opens the mail app (mailto:).
 */
export function ContactForm({ email, text }: { email?: string; text: SiteText }) {
  const inEditor = useContext(EditorMarksContext);
  const endpoint = useContext(FormEndpointContext);
  const live = Boolean(endpoint) && !inEditor;
  const [state, setState] = useState<State>({ status: "idle" });
  const started = useRef<HTMLInputElement>(null);

  // When the form appears (and again after "send another"): the API refuses forms filled in under 3 s.
  useEffect(() => {
    if (started.current) started.current.value = String(Date.now());
  }, [state.status]);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inEditor || !endpoint || state.status === "sending") return;
    setState({ status: "sending" });
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ kind: "contact", ...fields }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: SubmissionError };
      setState(body.ok ? { status: "sent" } : { status: "error", error: body.error && body.error in ERROR_TEXT ? body.error : "server" });
    } catch {
      setState({ status: "error", error: "server" });
    }
  };

  if (state.status === "sent") {
    return (
      <div className="grid content-center gap-4 p-6 text-center @3xl:p-8" style={tint} role="status" data-testid="contact-sent">
        <p className="text-lg font-semibold">{text.sent}</p>
        <button type="button" className="justify-self-center text-sm underline underline-offset-4" onClick={() => setState({ status: "idle" })}>
          {text.sendAnother}
        </button>
      </div>
    );
  }

  return (
    <form
      className="grid gap-4 p-6 @3xl:p-8"
      style={tint}
      {...(live
        ? { action: endpoint!, method: "post" }
        : { action: `mailto:${email ?? ""}`, method: "post", encType: "text/plain" })}
      onSubmit={inEditor || live ? onSubmit : undefined}
    >
      {live && (
        <>
          <input type="hidden" name="kind" value="contact" />
          <input ref={started} type="hidden" name={STARTED_FIELD} defaultValue="" />
          {/* Honeypot: invisible to people (and screen readers); bots that fill every field get dropped. */}
          <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, overflow: "hidden" }}>
            <label>
              Company
              <input name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" />
            </label>
          </div>
        </>
      )}
      <div className="grid gap-4 @xl:grid-cols-2">
        <input name="name" aria-label={text.yourName} placeholder={text.yourName} required={live} maxLength={80} autoComplete="name" className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
        <input name="email" aria-label={text.email} type="email" placeholder={text.email} maxLength={254} autoComplete="email" className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
      </div>
      {live && (
        <input name="phone" aria-label={text.phoneOptional} type="tel" placeholder={text.phoneOptional} maxLength={30} autoComplete="tel" className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
      )}
      <textarea name="message" aria-label={text.message} placeholder={text.message} rows={5} required={live} maxLength={2000} className="resize-none px-4 py-3 text-sm outline-none" style={fieldStyle} />
      <div className="flex flex-wrap items-center gap-3">
        <SiteButton type="submit" className="justify-self-start">
          {state.status === "sending" ? text.sending : text.send}
        </SiteButton>
        {state.status === "error" && (
          <p role="alert" className="text-sm font-medium" style={{ color: "#b91c1c" }}>
            {text[ERROR_TEXT[state.error]]}
          </p>
        )}
      </div>
    </form>
  );
}
