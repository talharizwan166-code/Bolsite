import { safeHref } from "@/lib/safe-url";
import type { PropsOf, SectionStyle } from "@/types/site";
import { cn } from "@/lib/utils";
import { Container } from "../primitives";
import { Typed } from "../Typed";

const LOGO_SIZE: Record<PropsOf<"navbar">["logoSize"], string> = {
  sm: "text-base",
  md: "text-xl",
  lg: "text-2xl",
  xl: "text-3xl",
};

export function NavbarSection({ props, style }: { props: PropsOf<"navbar">; style: SectionStyle }) {
  const reversed = style.align === "right";
  const centered = style.align === "center";
  return (
    <Container
      className={cn(
        "flex flex-wrap items-center gap-x-8 gap-y-3",
        centered ? "flex-col justify-center" : "justify-between",
        reversed && "flex-row-reverse",
      )}
    >
      <a href="#" className={cn("font-extrabold tracking-tight", LOGO_SIZE[props.logoSize])}>
        <span style={{ color: "var(--site-primary)" }}>●</span> <Typed text={props.logoText} field="logoText" />
      </a>
      {props.links.length > 0 && (
        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium">
          {props.links.map((l, i) => (
            <a key={i} href={safeHref(l.href)} className="opacity-75 transition-opacity hover:opacity-100">
              <Typed text={l.label} field={`links.${i}.label`} />
            </a>
          ))}
        </nav>
      )}
    </Container>
  );
}
