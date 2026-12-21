import { Mail, MapPin, Phone } from "lucide-react";
import type { PropsOf, SectionStyle } from "@/types/site";
import { cn } from "@/lib/utils";
import { ALIGN_TEXT } from "@/lib/theme";
import { Container, muted } from "../primitives";
import { Typed } from "../Typed";
import type { SiteText } from "../site-words";
import { ContactForm } from "./ContactForm";

export function ContactSection({ props, style, text }: { props: PropsOf<"contact">; style: SectionStyle; text: SiteText }) {
  const t = text;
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

      {props.showForm && <ContactForm email={props.email} text={t} />}
    </Container>
  );
}
