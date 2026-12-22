import { normalizePhone } from "@/lib/phone";
import type { SiteSchema } from "@/types/site";

/**
 * People say WhatsApp numbers the local way ("0300 1234567"); the schema stores international "+923001234567".
 * Before Zod checks an agent tool call, rewrite the `phone` of WhatsApp sections it creates or edits.
 * Anything that is not a phone number is left alone (Zod then rejects it with a clear message).
 */
export function fixWhatsAppPhones(name: string, args: unknown, site: SiteSchema | null): unknown {
  if (!args || typeof args !== "object") return args;
  const a = args as Record<string, unknown>;
  const fixProps = (props: unknown) => {
    if (!props || typeof props !== "object" || typeof (props as Record<string, unknown>).phone !== "string") return props;
    const p = props as Record<string, unknown>;
    const digits = normalizePhone(p.phone as string);
    return digits ? { ...p, phone: `+${digits}` } : p;
  };
  const fixSection = (s: unknown) => {
    if (!s || typeof s !== "object" || (s as Record<string, unknown>).type !== "whatsapp") return s;
    return { ...(s as Record<string, unknown>), props: fixProps((s as Record<string, unknown>).props) };
  };

  if (name === "add_section") return fixSection(a);
  if (name === "create_site" && Array.isArray(a.sections)) return { ...a, sections: a.sections.map(fixSection) };
  if (name === "update_section_props") {
    const target = site?.sections.find((s) => s.id === a.sectionId);
    if (target?.type === "whatsapp") return { ...a, props: fixProps(a.props) };
  }
  return args;
}
