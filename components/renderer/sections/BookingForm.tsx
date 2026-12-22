"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { freeSlots, generateSlots, upcomingDates, weekdayOf, type OpeningHours, type TakenSlot } from "@/lib/booking";
import { HONEYPOT_FIELD, type SubmissionError } from "@/lib/submission-schema";
import { livePageUrl, siteApi, useLiveMode } from "../live";
import { useNow } from "../use-now";
import type { SiteText } from "../site-words";

type Service = { name: string; durationMin: number; price?: string };
type Props = { sectionId: string; services: Service[]; openingHours: OpeningHours; slotMinutes: number; text: SiteText };

const fieldStyle = {
  background: "var(--site-bg)",
  border: "1px solid color-mix(in oklab, var(--site-text) 14%, transparent)",
  borderRadius: "calc(var(--site-radius-card) * 0.6)",
  color: "var(--site-text)",
} as const;

const ERROR_TEXT: Partial<Record<SubmissionError, keyof SiteText>> = {
  rateLimited: "errorRateLimited",
  notPublished: "errorNotPublished",
  slotTaken: "errorSlotTaken",
};

type Status = { s: "idle" | "sending" | "sent" } | { s: "error"; error: keyof SiteText };

/**
 * Pick a service, a day and a free start time, then name and phone. Only future times inside opening hours,
 * minus times already booked (fetched from the slots API: times only, nothing personal).
 * Editor: works as a preview, sends nothing. Exported HTML (no JavaScript): a link to the live page.
 */
export function BookingForm({ sectionId, services, openingHours, slotMinutes, text }: Props) {
  const { mode, endpoint } = useLiveMode();
  const now = useNow();
  const [service, setService] = useState(0);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [taken, setTaken] = useState<Record<string, TakenSlot[]>>({});
  const [status, setStatus] = useState<Status>({ s: "idle" });
  const startedAt = useRef(0);
  const honeypot = useRef<HTMLInputElement>(null);

  const dates = useMemo(() => (now ? upcomingDates(now).filter((d) => openingHours[weekdayOf(d)]) : []), [now, openingHours]);
  const svc = services[Math.min(service, services.length - 1)];
  // Default: the first day that still has a start time left (in the evening, today is over: start with tomorrow).
  const firstOpenDay = useMemo(
    () => (svc ? dates.find((d) => generateSlots({ hours: openingHours, date: d, slotMinutes, durationMin: svc.durationMin, now }).length > 0) : undefined),
    [dates, svc, openingHours, slotMinutes, now],
  );
  const day = date && dates.includes(date) ? date : (firstOpenDay ?? dates[0] ?? null);
  const live = mode === "published" && endpoint;

  useEffect(() => {
    startedAt.current = Date.now();
  }, []);

  // Times already booked on the chosen day (published pages only).
  useEffect(() => {
    if (!live || !day || taken[day]) return;
    let alive = true;
    fetch(`${siteApi(endpoint, "slots")}?section=${encodeURIComponent(sectionId)}&date=${day}`, { headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : { taken: [] }))
      .then((body: { taken?: TakenSlot[] }) => alive && setTaken((m) => ({ ...m, [day]: body.taken ?? [] })))
      .catch(() => alive && setTaken((m) => ({ ...m, [day]: [] })));
    return () => {
      alive = false;
    };
  }, [live, endpoint, day, sectionId, taken]);

  const loading = Boolean(live && day && !taken[day]);
  const slots = useMemo(() => {
    if (!day || !svc || !now) return [];
    const all = generateSlots({ hours: openingHours, date: day, slotMinutes, durationMin: svc.durationMin, now });
    return freeSlots(all, taken[day] ?? [], svc.durationMin);
  }, [day, svc, now, openingHours, slotMinutes, taken]);
  const chosen = time && slots.includes(time) ? time : null;

  if (mode === "export") {
    return endpoint ? (
      <a href={`${livePageUrl(endpoint)}#booking`} className="inline-flex px-6 py-3 text-sm font-semibold" style={{ borderRadius: "var(--site-radius)", background: "var(--site-primary)", color: "var(--site-primary-fg)" }}>
        {text.bookOnline}
      </a>
    ) : null;
  }

  if (status.s === "sent") {
    return (
      <div className="grid content-center gap-3 p-2 text-center" role="status" data-testid="booking-sent">
        <p className="text-lg font-semibold">{text.booked}</p>
        {svc && chosen && day && (
          <p className="text-sm" dir="auto">
            {svc.name} · {formatDay(day, text.locale)} · <span dir="ltr">{chosen}</span>
          </p>
        )}
      </div>
    );
  }

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!live || !day || !chosen || status.s === "sending") return;
    const form = new FormData(e.currentTarget);
    setStatus({ s: "sending" });
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          kind: "booking",
          section: sectionId,
          service,
          date: day,
          time: chosen,
          name: form.get("name"),
          phone: form.get("phone"),
          note: form.get("note"),
          [HONEYPOT_FIELD]: honeypot.current?.value ?? "",
          _ts: startedAt.current,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: SubmissionError };
      if (body.ok) return setStatus({ s: "sent" });
      if (body.error === "slotTaken") setTaken((m) => Object.fromEntries(Object.entries(m).filter(([d]) => d !== day))); // refetch
      setStatus({ s: "error", error: (body.error && ERROR_TEXT[body.error]) || "errorUnavailable" });
    } catch {
      setStatus({ s: "error", error: "errorServer" });
    }
  };

  return (
    <form className="grid gap-4" onSubmit={onSubmit} data-testid="booking-form" aria-label={text.bookOnline}>
      <div aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1, overflow: "hidden" }}>
        <label>
          Company
          <input ref={honeypot} name={HONEYPOT_FIELD} tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>
      <label className="grid gap-1.5 text-sm font-medium">
        {text.service}
        <select value={service} onChange={(e) => setService(Number(e.target.value))} className="px-3 py-2.5 text-sm" style={fieldStyle}>
          {services.map((s, i) => (
            <option key={i} value={i}>
              {s.name} · {s.durationMin} {text.minutes}
              {s.price ? ` · ${s.price}` : ""}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        {text.date}
        <select value={day ?? ""} onChange={(e) => setDate(e.target.value)} className="px-3 py-2.5 text-sm" style={fieldStyle} disabled={dates.length === 0}>
          {dates.map((d) => (
            <option key={d} value={d}>
              {formatDay(d, text.locale)}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-medium">{text.time}</legend>
        {loading ? (
          <p className="text-sm" style={{ opacity: 0.7 }}>
            {text.loadingSlots}
          </p>
        ) : slots.length === 0 ? (
          now ? (
            <p className="text-sm" style={{ opacity: 0.7 }}>
              {text.noSlots}
            </p>
          ) : null
        ) : (
          <div className="grid grid-cols-3 gap-2 @xl:grid-cols-4" role="radiogroup" aria-label={text.time} data-testid="booking-slots">
            {slots.map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={chosen === s}
                onClick={() => setTime(s)}
                dir="ltr"
                className="px-2 py-2 text-sm font-medium tabular-nums"
                style={{
                  ...fieldStyle,
                  ...(chosen === s ? { background: "var(--site-primary)", color: "var(--site-primary-fg)", borderColor: "var(--site-primary)" } : {}),
                }}
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </fieldset>
      <div className="grid gap-3 @xl:grid-cols-2">
        <input name="name" required maxLength={80} autoComplete="name" placeholder={text.yourName} aria-label={text.yourName} className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
        <input name="phone" type="tel" required maxLength={30} autoComplete="tel" placeholder={text.yourPhone} aria-label={text.yourPhone} className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
      </div>
      <input name="note" maxLength={500} placeholder={text.noteOptional} aria-label={text.noteOptional} className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={!chosen || status.s === "sending"}
          className="inline-flex items-center justify-center px-6 py-3 text-sm font-semibold disabled:opacity-60"
          style={{ borderRadius: "var(--site-radius)", background: "var(--site-primary)", color: "var(--site-primary-fg)", border: "1.5px solid var(--site-primary)" }}
        >
          {status.s === "sending" ? text.sending : text.bookNow}
        </button>
        {status.s === "error" && (
          <p role="alert" className="text-sm font-medium" style={{ color: "#b91c1c" }}>
            {text[status.error]}
          </p>
        )}
      </div>
    </form>
  );
}

/** "Thu, 24 Dec" in the site's language. The date string is a calendar date, so format it in UTC. */
function formatDay(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

