import { Clock } from "lucide-react";
import { WEEKDAYS } from "@/lib/booking";
import type { PropsOf, SectionStyle } from "@/types/site";
import { Container, SectionTitle, muted, tint } from "../primitives";
import { Typed } from "../Typed";
import type { SiteText } from "../site-words";
import type { SectionCtx } from "../section-ctx";
import { BookingForm } from "./BookingForm";

/** Booking: services and opening hours (server-rendered) + the booking form (a small client island). */
export function BookingSection({ props, style, text, ctx }: { props: PropsOf<"booking">; style: SectionStyle; text: SiteText; ctx: SectionCtx }) {
  const t = text;
  return (
    <Container>
      <SectionTitle align={style.align} eyebrow={t.bookOnline}>
        <Typed text={props.title} field="title" />
      </SectionTitle>
      <div className="grid gap-8 text-start @3xl:grid-cols-[1fr_1.25fr] @3xl:gap-12">
        <div className="flex flex-col gap-8">
          <ul className="flex flex-col gap-3" aria-label={t.service}>
            {props.services.map((s, i) => (
              <li key={i} className="flex items-center gap-4 border-b border-dashed pb-3" style={{ borderColor: "color-mix(in oklab, var(--site-text) 15%, transparent)" }}>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    <Typed text={s.name} field={`services.${i}.name`} />
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-sm" style={muted}>
                    <Clock className="size-3.5" aria-hidden /> {s.durationMin} {t.minutes}
                  </p>
                </div>
                {s.price && (
                  <span className="shrink-0 text-sm font-bold" style={{ color: "var(--site-primary-text)" }}>
                    <Typed text={s.price} field={`services.${i}.price`} />
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div>
            <h3 className="mb-3 text-sm font-semibold tracking-wide uppercase" style={muted}>
              {t.openingHours}
            </h3>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
              {WEEKDAYS.map((d) => {
                const h = props.openingHours[d];
                return (
                  <div key={d} className="contents">
                    <dt style={muted}>{t[d]}</dt>
                    <dd className="font-medium tabular-nums" dir="ltr" style={{ textAlign: "start" }}>
                      {h ? `${h.open} – ${h.close}` : t.closed}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
        </div>
        <div className="p-6 @3xl:p-8" style={tint}>
          <BookingForm sectionId={ctx.sectionId} services={props.services} openingHours={props.openingHours} slotMinutes={props.slotMinutes} text={t} />
        </div>
      </div>
    </Container>
  );
}
