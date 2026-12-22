import { safeHref } from "@/lib/safe-url";
import type { PropsOf, SectionStyle } from "@/types/site";
import { cn } from "@/lib/utils";
import { Container, muted } from "../primitives";
import { Typed } from "../Typed";

const ALIGN: Record<SectionStyle["align"], string> = {
  left: "items-start text-start",
  center: "items-center text-center",
  right: "items-end text-end @3xl:flex-row-reverse",
};

export function FooterSection({ props, style }: { props: PropsOf<"footer">; style: SectionStyle }) {
  return (
    <Container>
      <div
        className={cn(
          "flex flex-col gap-4 border-t pt-8 text-sm @3xl:flex-row @3xl:items-center @3xl:justify-between",
          ALIGN[style.align],
        )}
        style={{ borderColor: "color-mix(in oklab, var(--site-text) 12%, transparent)" }}
      >
        <p style={muted}>
          <Typed text={props.text} field="text" />
        </p>
        {props.links.length > 0 && (
          <nav className="flex flex-wrap gap-5 font-medium">
            {props.links.map((l, i) => (
              <a key={i} href={safeHref(l.href)} className="opacity-75 transition-opacity hover:opacity-100">
                <Typed text={l.label} field={`links.${i}.label`} />
              </a>
            ))}
          </nav>
        )}
      </div>
    </Container>
  );
}
