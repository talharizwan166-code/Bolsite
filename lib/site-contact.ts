import { normalizePhone } from "@/lib/phone";
import type { SectionOf, SiteSchema } from "@/types/site";

/** The first visible WhatsApp section that floats (rendered once, at the end of the site root). */
export function floatingWhatsApp(site: SiteSchema): SectionOf<"whatsapp"> | null {
  const s = site.sections.find((x) => x.type === "whatsapp" && !x.hidden && x.props.display === "floating");
  return (s as SectionOf<"whatsapp"> | undefined) ?? null;
}

/**
 * The business's WhatsApp number in international digits, for "Send order on WhatsApp":
 * a WhatsApp section's number, else the contact section's phone. null when there is none.
 */
export function businessWhatsApp(site: SiteSchema): string | null {
  for (const s of site.sections) if (s.type === "whatsapp" && !s.hidden) return normalizePhone(s.props.phone);
  for (const s of site.sections) if (s.type === "contact" && !s.hidden && s.props.phone) return normalizePhone(s.props.phone);
  return null;
}

/** https://wa.me/<digits>?text=… for a WhatsApp section's props. */
export function whatsappHref(props: { phone: string; message: string }): string {
  const digits = props.phone.replace(/\D/g, "");
  return `https://wa.me/${digits}${props.message ? `?text=${encodeURIComponent(props.message)}` : ""}`;
}
