import type { PropsOf, SectionStyle } from "@/types/site";
import { cn } from "@/lib/utils";
import { getIcon } from "@/lib/icons";
import { ALIGN_ITEMS, ALIGN_TEXT } from "@/lib/theme";
import { Container, SectionTitle, muted, tint } from "../primitives";
import { Typed } from "../Typed";

export function FeaturesSection({ props, style }: { props: PropsOf<"features">; style: SectionStyle }) {
  return (
    <Container>
      <SectionTitle align={style.align}>
        <Typed text={props.title} field="title" />
      </SectionTitle>
      <div className="grid gap-5 @xl:grid-cols-2 @4xl:grid-cols-3">
        {props.items.map((item, i) => {
          const Icon = getIcon(item.icon);
          return (
            <div key={i} className={cn("flex flex-col gap-3 p-6", ALIGN_ITEMS[style.align], ALIGN_TEXT[style.align])} style={tint}>
              <span
                className="grid size-11 place-items-center"
                style={{ background: "var(--site-primary)", color: "var(--site-primary-fg)", borderRadius: "calc(var(--site-radius-card) * 0.75)" }}
              >
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="text-lg font-semibold">
                <Typed text={item.title} field={`items.${i}.title`} />
              </h3>
              <p className="text-sm leading-relaxed" style={muted}>
                <Typed text={item.text} field={`items.${i}.text`} />
              </p>
            </div>
          );
        })}
      </div>
    </Container>
  );
}
