import type { PropsOf, SectionStyle } from "@/types/site";
import { whatsappHref } from "@/lib/site-contact";
import { cn } from "@/lib/utils";
import { ALIGN_TEXT } from "@/lib/theme";
import { Container } from "../primitives";
import { Typed } from "../Typed";
import type { SiteText } from "../site-words";

/** WhatsApp greens, darkened for contrast with white: the round icon button 3.5:1 (graphics need 3:1), text on the banner button 5.4:1. */
const WA_GREEN = "#189D4A";
const WA_DARK = "#0F7A36";

export function WhatsAppGlyph({ className }: { className?: string }) {
  // A speech bubble with a phone handset: the WhatsApp shape, drawn here (no external icon font or image).
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden fill="currentColor">
      <path d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8C29 8.7 23.2 3 16 3Zm0 23.3c-2.1 0-4.1-.6-5.9-1.7l-.4-.3-3.8 1.2 1.2-3.7-.3-.4a10.4 10.4 0 0 1-1.7-5.6C5.1 9.9 10 5.2 16 5.2s10.9 4.7 10.9 10.6S22 26.3 16 26.3Z" />
      <path d="M21.9 18.7c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2l-1 1.2c-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.8-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.6l.5-.6.3-.5c.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.2.2 2.1 3.2 5.1 4.5 2.5 1 3 .8 3.6.8.5-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.3Z" />
    </svg>
  );
}

/**
 * WhatsApp section. "banner": a strip in the page with the label and a chat button.
 * "floating": nothing here; SiteRoot renders the round button once, stuck to the bottom corner (FloatingWhatsApp).
 * Plain links to wa.me, so it works in exported HTML too.
 */
export function WhatsAppSection({ props, style, text }: { props: PropsOf<"whatsapp">; style: SectionStyle; text: SiteText }) {
  if (props.display === "floating") return null;
  return (
    <Container>
      <div
        className={cn("flex flex-col items-center gap-4 px-6 py-6 @3xl:flex-row @3xl:justify-between @3xl:px-10", ALIGN_TEXT[style.align])}
        style={{ borderRadius: "var(--site-radius-card)", background: "color-mix(in oklab, #25D366 12%, var(--site-bg))" }}
      >
        <p className="text-lg font-semibold text-balance">
          <Typed text={props.label} field="label" />
        </p>
        <a
          href={whatsappHref(props)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={text.whatsappAria}
          className="inline-flex shrink-0 items-center gap-2 px-6 py-3 text-sm font-semibold text-white transition-[filter] hover:brightness-110"
          style={{ background: WA_DARK, borderRadius: "var(--site-radius)" }}
          data-testid="whatsapp-banner"
        >
          <WhatsAppGlyph className="size-5" />
          WhatsApp
        </a>
      </div>
    </Container>
  );
}

/**
 * The round floating button. Sticky at the end of the site root (not position: fixed), so it stays inside the
 * editor's preview frame and still follows the visitor down a published page. Bottom-right, bottom-left on RTL.
 */
export function FloatingWhatsApp({ props, text }: { props: PropsOf<"whatsapp">; text: SiteText }) {
  return (
    <div className="pointer-events-none sticky bottom-0 z-40 h-0">
      <a
        href={whatsappHref(props)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${text.whatsappAria}: ${props.label}`}
        title={props.label}
        data-testid="whatsapp-floating"
        className="pointer-events-auto absolute end-5 bottom-5 grid size-14 place-items-center rounded-full text-white shadow-[0_10px_30px_-8px_rgba(0,0,0,0.45)] transition-transform hover:scale-105"
        style={{ background: WA_GREEN }}
      >
        <WhatsAppGlyph className="size-8" />
      </a>
    </div>
  );
}
