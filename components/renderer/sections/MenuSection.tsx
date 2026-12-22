import type { PropsOf, SectionStyle } from "@/types/site";
import { Container, SectionTitle, muted } from "../primitives";
import { Typed } from "../Typed";
import type { SiteText } from "../site-words";
import type { SectionCtx } from "../section-ctx";
import { OrderButton, OrderCart } from "./MenuOrdering";

export function MenuSection({ props, style, text, ctx }: { props: PropsOf<"menu">; style: SectionStyle; text: SiteText; ctx: SectionCtx }) {
  const t = text;
  const ordering = props.items.some((i) => i.orderable);
  return (
    <Container>
      <SectionTitle align={style.align} eyebrow={t.menu}>
        <Typed text={props.title} field="title" />
      </SectionTitle>
      <ul className="grid gap-x-12 gap-y-2 @3xl:grid-cols-2">
        {props.items.map((item, i) => (
          <li
            key={i}
            className="flex items-start gap-4 border-b border-dashed py-5 text-start"
            style={{ borderColor: "color-mix(in oklab, var(--site-text) 15%, transparent)" }}
          >
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">
                <Typed text={item.name} field={`items.${i}.name`} />
              </h3>
              {item.description && (
                <p className="mt-1 text-sm leading-relaxed" style={muted}>
                  <Typed text={item.description} field={`items.${i}.description`} />
                </p>
              )}
              {item.orderable && <OrderButton sectionId={ctx.sectionId} index={i} text={t} name={item.name} />}
            </div>
            <span
              className="shrink-0 px-3 py-1 text-sm font-bold whitespace-nowrap"
              style={{
                color: "var(--site-primary-text)",
                background: "color-mix(in oklab, var(--site-primary) 10%, transparent)",
                borderRadius: "var(--site-radius)",
              }}
            >
              <Typed text={item.price} field={`items.${i}.price`} />
            </span>
          </li>
        ))}
      </ul>
      {ordering && <OrderCart sectionId={ctx.sectionId} items={props.items} text={t} whatsapp={ctx.whatsapp} liftForWhatsApp={ctx.floatingWhatsApp} />}
    </Container>
  );
}
