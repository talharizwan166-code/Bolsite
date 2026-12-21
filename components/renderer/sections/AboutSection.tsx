import type { PropsOf, SectionStyle } from "@/types/site";
import { cn } from "@/lib/utils";
import { ALIGN_TEXT } from "@/lib/theme";
import { Container, SiteImage, muted } from "../primitives";
import { Typed } from "../Typed";
import type { SiteText } from "../site-words";

export function AboutSection({ props, style, text }: { props: PropsOf<"about">; style: SectionStyle; text: SiteText }) {
  const t = text;
  const hasImage = Boolean(props.imageUrl);
  return (
    <Container className={cn("grid items-center gap-10 @3xl:gap-16", hasImage && "@3xl:grid-cols-2")}>
      {hasImage && (
        <div className={cn("aspect-[4/3] overflow-hidden", style.align === "right" && "@3xl:order-2")} style={{ borderRadius: "var(--site-radius-card)" }}>
          <SiteImage src={props.imageUrl!} alt={props.title} />
        </div>
      )}
      <div className={cn(ALIGN_TEXT[style.align], !hasImage && "mx-auto max-w-3xl")}>
        <p className="mb-3 text-xs font-semibold tracking-[0.18em] uppercase" style={{ color: "var(--site-primary-text)" }}>
          {t.aboutUs}
        </p>
        <h2 className="mb-5 text-3xl font-bold tracking-tight text-balance @3xl:text-4xl">
          <Typed text={props.title} field="title" />
        </h2>
        <p className="text-lg leading-relaxed whitespace-pre-line text-pretty" style={muted}>
          <Typed text={props.text} field="text" />
        </p>
      </div>
    </Container>
  );
}
