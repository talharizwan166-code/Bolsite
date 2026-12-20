import type { PropsOf, SectionStyle } from "@/types/site";
import { cn } from "@/lib/utils";
import { ALIGN_ITEMS, ALIGN_TEXT } from "@/lib/theme";
import { Container, SiteButton, SiteImage, muted } from "../primitives";
import { Typed } from "../Typed";

const HEADING_SIZE: Record<PropsOf<"hero">["headingSize"], string> = {
  md: "text-3xl @3xl:text-4xl",
  lg: "text-4xl @3xl:text-5xl",
  xl: "text-4xl @3xl:text-6xl",
  "2xl": "text-5xl @3xl:text-7xl",
};

export function HeroSection({ props, style }: { props: PropsOf<"hero">; style: SectionStyle }) {
  const hasImage = Boolean(props.imageUrl);
  // With an image and centred text, stack the image below for balance.
  const split = hasImage && style.align !== "center";

  return (
    <Container className={cn("grid items-center gap-10 @3xl:gap-16", split && "@3xl:grid-cols-2")}>
      <div className={cn("flex flex-col gap-6", ALIGN_ITEMS[style.align], ALIGN_TEXT[style.align], style.align === "right" && split && "@3xl:order-2")}>
        <h1 className={cn("leading-[1.05] font-extrabold tracking-tight text-balance", HEADING_SIZE[props.headingSize])}>
          <Typed text={props.heading} field="heading" />
        </h1>
        {props.subheading && (
          <p className={cn("max-w-xl text-lg leading-relaxed text-pretty", style.align === "center" && "mx-auto")} style={muted}>
            <Typed text={props.subheading} field="subheading" />
          </p>
        )}
        {props.buttonText && (
          <div className="mt-2 flex flex-wrap gap-3">
            <SiteButton>
              <Typed text={props.buttonText} field="buttonText" /> <span className="inline-block [&:dir(rtl)]:-scale-x-100">→</span>
            </SiteButton>
          </div>
        )}
      </div>

      {hasImage && (
        <div className={cn("relative", !split && "mx-auto w-full max-w-4xl")}>
          <div
            aria-hidden
            className="absolute -inset-3 -z-0 rotate-2 opacity-60 [&:dir(rtl)]:-rotate-2"
            style={{ background: "var(--site-secondary)", borderRadius: "var(--site-radius-card)" }}
          />
          <div className={cn("relative overflow-hidden shadow-2xl", split ? "aspect-[4/3.4]" : "aspect-[16/8]")} style={{ borderRadius: "var(--site-radius-card)" }}>
            <SiteImage src={props.imageUrl!} alt={props.heading} priority />
          </div>
        </div>
      )}
    </Container>
  );
}
