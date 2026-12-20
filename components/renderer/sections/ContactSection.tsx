import { Mail, MapPin, Phone } from "lucide-react";
import type { PropsOf, SectionStyle } from "@/types/site";
import { cn } from "@/lib/utils";
import { ALIGN_TEXT } from "@/lib/theme";
import { Container, SiteButton, muted, tint } from "../primitives";
import { Typed } from "../Typed";
import { useSiteText } from "../site-text";

const fieldStyle = {
  background: "var(--site-bg)",
  border: "1px solid color-mix(in oklab, var(--site-text) 14%, transparent)",
  borderRadius: "calc(var(--site-radius-card) * 0.6)",
  color: "var(--site-text)",
} as const;

export function ContactSection({ props, style }: { props: PropsOf<"contact">; style: SectionStyle }) {
  const t = useSiteText();
  const details = [
    props.email && { icon: Mail, label: t.email, field: "email", value: props.email, href: `mailto:${props.email}` },
    props.phone && { icon: Phone, label: t.phone, field: "phone", value: props.phone, href: `tel:${props.phone.replace(/\s/g, "")}` },
    props.address && { icon: MapPin, label: t.address, field: "address", value: props.address },
  ].filter(Boolean) as { icon: typeof Mail; label: string; field: string; value: string; href?: string }[];

  return (
    <Container className={cn("grid gap-10 @3xl:gap-14", props.showForm && "@3xl:grid-cols-[1fr_1.2fr]")}>
      <div className={ALIGN_TEXT[style.align]}>
        <p className="mb-3 text-xs font-semibold tracking-[0.18em] uppercase" style={{ color: "var(--site-primary-text)" }}>
          {t.contact}
        </p>
        <h2 className="mb-8 text-3xl font-bold tracking-tight text-balance @3xl:text-4xl">
          <Typed text={props.title} field="title" />
        </h2>
        <ul className="flex flex-col gap-5 text-start">
          {details.map(({ icon: Icon, label, field, value, href }) => (
            <li key={label} className="flex items-start gap-4">
              <span
                className="grid size-10 shrink-0 place-items-center"
                style={{ background: "color-mix(in oklab, var(--site-primary) 12%, transparent)", color: "var(--site-primary-text)", borderRadius: "9999px" }}
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <div>
                <p className="text-xs font-medium tracking-wide uppercase" style={muted}>
                  {label}
                </p>
                {href ? (
                  <a href={href} className="font-medium hover:underline">
                    <Typed text={value} field={field} />
                  </a>
                ) : (
                  <p className="font-medium">
                    <Typed text={value} field={field} />
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {props.showForm && (
        <form
          className="grid gap-4 p-6 @3xl:p-8"
          style={tint}
          // The editor stops submission (onSubmit); an exported page has no JavaScript, so it opens the visitor's mail app.
          action={`mailto:${props.email ?? ""}`}
          method="post"
          encType="text/plain"
          onSubmit={(e) => e.preventDefault()}
        >
          <div className="grid gap-4 @xl:grid-cols-2">
            <input name="name" aria-label={t.yourName} placeholder={t.yourName} className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
            <input name="email" aria-label={t.email} type="email" placeholder={t.email} className="px-4 py-3 text-sm outline-none" style={fieldStyle} />
          </div>
          <textarea name="message" aria-label={t.message} placeholder={t.message} rows={5} className="resize-none px-4 py-3 text-sm outline-none" style={fieldStyle} />
          <SiteButton type="submit" className="justify-self-start">
            {t.send}
          </SiteButton>
        </form>
      )}
    </Container>
  );
}
