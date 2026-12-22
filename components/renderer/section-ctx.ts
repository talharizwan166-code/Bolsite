/**
 * Facts about the whole site that a section component may need, passed by the renderer:
 * its own id (to tell the API which menu/booking section an order or booking belongs to) and the business's
 * WhatsApp number ("Send order on WhatsApp").
 */
export type SectionCtx = {
  sectionId: string;
  /** International digits, or null. */
  whatsapp: string | null;
  /** A floating WhatsApp button is shown (bottom bars move up to stay clear of it). */
  floatingWhatsApp: boolean;
};
