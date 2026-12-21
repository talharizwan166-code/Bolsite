import type { PropsOf, SectionStyle } from "@/types/site";
import { Container, SectionTitle, muted } from "../primitives";
import { Typed } from "../Typed";
import type { SiteText } from "../site-words";

export function TestimonialsSection({ props, style, text }: { props: PropsOf<"testimonials">; style: SectionStyle; text: SiteText }) {
  const words = text;
  return (
    <Container>
      <SectionTitle align={style.align} eyebrow={words.reviews}>
        <Typed text={props.title} field="title" />
      </SectionTitle>
      <div className="grid gap-5 @3xl:grid-cols-3">
        {props.items.map((t, i) => (
          <figure
            key={i}
            className="flex flex-col justify-between gap-6 p-7 text-start shadow-[0_1px_0_rgba(0,0,0,0.04),0_12px_32px_-16px_rgba(0,0,0,0.18)]"
            style={{ background: "var(--site-bg)", borderRadius: "var(--site-radius-card)" }}
          >
            <div>
              <div className="mb-4 text-sm tracking-widest" style={{ color: "var(--site-primary-text)" }} aria-label={words.fiveStars}>
                ★★★★★
              </div>
              <blockquote className="leading-relaxed">
                “<Typed text={t.quote} field={`items.${i}.quote`} />”
              </blockquote>
            </div>
            <figcaption className="flex items-center gap-3 text-sm font-semibold">
              <span
                className="grid size-9 place-items-center text-xs font-bold"
                style={{ background: "var(--site-secondary)", color: "var(--site-text)", borderRadius: "9999px" }}
              >
                {t.author.trim().charAt(0).toUpperCase()}
              </span>
              <span style={muted}>
                <Typed text={t.author} field={`items.${i}.author`} />
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </Container>
  );
}
