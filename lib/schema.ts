import { z } from "zod";
import { isSafeHref, isSafeImageUrl } from "@/lib/safe-url";

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

export const HexColor = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{3}){1,2}$/, "Must be a hex colour like #EC4899");

export const FONT_KEYS = ["inter", "poppins", "playfair", "nunito", "roboto-mono"] as const;
export const RADIUS_KEYS = ["none", "sm", "md", "lg", "full"] as const;
export const ALIGN_KEYS = ["left", "center", "right"] as const;
export const PADDING_KEYS = ["sm", "md", "lg"] as const;
export const LOGO_SIZES = ["sm", "md", "lg", "xl"] as const;
export const HEADING_SIZES = ["md", "lg", "xl", "2xl"] as const;
/** Language the website's CONTENT is written in. Urdu sites render right-to-left with Urdu fonts. */
export const SITE_LANGUAGES = ["en", "ur"] as const;

export const FontKey = z.enum(FONT_KEYS);
export const RadiusKey = z.enum(RADIUS_KEYS);

const Link = z.object({
  label: z.string().min(1).max(40),
  // No javascript:/data: links: published sites run on BolSite's own domain (lib/safe-url.ts).
  href: z.string().min(1).max(300).refine(isSafeHref, "Links must be http(s), mailto:, tel:, #section or /path"),
});

const ImageUrl = z.url().max(1000).refine(isSafeImageUrl, "Images must be https URLs");
const ShortText = z.string().min(1).max(120);
const LongText = z.string().min(1).max(1200);

/* ------------------------------------------------------------------ */
/* Theme                                                               */
/* ------------------------------------------------------------------ */

export const ThemeSchema = z.object({
  primary: HexColor,
  secondary: HexColor,
  background: HexColor,
  text: HexColor,
  font: FontKey,
  radius: RadiusKey,
});

/* ------------------------------------------------------------------ */
/* Section style + props                                               */
/* ------------------------------------------------------------------ */

export const SectionStyleSchema = z.object({
  align: z.enum(ALIGN_KEYS),
  padding: z.enum(PADDING_KEYS),
  background: HexColor.optional(),
});

export const NavbarProps = z.object({
  logoText: ShortText,
  logoSize: z.enum(LOGO_SIZES),
  links: z.array(Link).max(8),
});

export const HeroProps = z.object({
  heading: ShortText,
  subheading: z.string().max(400),
  buttonText: z.string().min(1).max(40).optional(),
  imageUrl: ImageUrl.optional(),
  headingSize: z.enum(HEADING_SIZES),
});

export const FeaturesProps = z.object({
  title: ShortText,
  items: z
    .array(z.object({ icon: z.string().min(1).max(40), title: ShortText, text: z.string().max(400) }))
    .max(12),
});

export const MenuProps = z.object({
  title: ShortText,
  items: z
    .array(
      z.object({
        name: ShortText,
        description: z.string().max(300),
        price: z.string().min(1).max(30),
        /** Visitors of the published site can add it to an order (Prompt 12.1). */
        orderable: z.boolean().optional(),
      }),
    )
    .max(30),
});

export const GalleryProps = z.object({
  title: ShortText,
  images: z.array(z.object({ url: ImageUrl, alt: z.string().max(200) })).max(24),
});

export const TestimonialsProps = z.object({
  title: ShortText,
  items: z.array(z.object({ quote: z.string().min(1).max(500), author: ShortText })).max(12),
});

export const AboutProps = z.object({
  title: ShortText,
  text: LongText,
  imageUrl: ImageUrl.optional(),
});

export const ContactProps = z.object({
  title: ShortText,
  email: z.email().optional(),
  phone: z.string().max(40).optional(),
  address: z.string().max(200).optional(),
  showForm: z.boolean(),
});

export const FooterProps = z.object({
  text: z.string().min(1).max(200),
  links: z.array(Link).max(8),
});

/** International phone number for wa.me links: "+" then 8-15 digits (e.g. +923001234567). */
export const InternationalPhone = z.string().regex(/^\+[1-9]\d{7,14}$/, "Use international format, e.g. +923001234567");
export const WHATSAPP_DISPLAYS = ["floating", "banner"] as const;

/**
 * WhatsApp chat button. display "floating" = round button fixed to the bottom corner (bottom-left on Urdu/RTL sites),
 * "banner" = a strip in the page. (The build doc calls this prop `style`; it is `display` here so it cannot be
 * confused with the section's own style object.)
 */
export const WhatsAppProps = z.object({
  phone: InternationalPhone,
  message: z.string().max(500),
  label: z.string().min(1).max(60),
  display: z.enum(WHATSAPP_DISPLAYS),
});

const ClockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour HH:MM, e.g. 10:00 or 20:30");
const DayHours = z
  .object({ open: ClockTime, close: ClockTime })
  .refine((h) => h.open < h.close, { message: "close must be after open" })
  .nullable();

/** Opening hours per weekday; null = closed that day. */
export const OpeningHoursSchema = z.object({ mon: DayHours, tue: DayHours, wed: DayHours, thu: DayHours, fri: DayHours, sat: DayHours, sun: DayHours });

export const BookingProps = z.object({
  title: ShortText,
  services: z
    .array(z.object({ name: ShortText, durationMin: z.number().int().min(5).max(480), price: z.string().min(1).max(30).optional() }))
    .min(1)
    .max(20),
  openingHours: OpeningHoursSchema,
  /** Minutes between possible start times (e.g. 30 → 10:00, 10:30, 11:00…). */
  slotMinutes: z.number().int().min(5).max(240),
});

/** Map of section type → its props schema. Used by operations to validate partial updates. */
export const SECTION_PROPS = {
  navbar: NavbarProps,
  hero: HeroProps,
  features: FeaturesProps,
  menu: MenuProps,
  gallery: GalleryProps,
  testimonials: TestimonialsProps,
  about: AboutProps,
  contact: ContactProps,
  footer: FooterProps,
  whatsapp: WhatsAppProps,
  booking: BookingProps,
} as const;

export const SECTION_TYPES = Object.keys(SECTION_PROPS) as (keyof typeof SECTION_PROPS)[];

/** `hidden` sections stay in the document (and history) but are not rendered or exported. */
const base = { id: z.string().min(4).max(32), style: SectionStyleSchema, hidden: z.boolean().optional() };

export const SectionSchema = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("navbar"), props: NavbarProps }),
  z.object({ ...base, type: z.literal("hero"), props: HeroProps }),
  z.object({ ...base, type: z.literal("features"), props: FeaturesProps }),
  z.object({ ...base, type: z.literal("menu"), props: MenuProps }),
  z.object({ ...base, type: z.literal("gallery"), props: GalleryProps }),
  z.object({ ...base, type: z.literal("testimonials"), props: TestimonialsProps }),
  z.object({ ...base, type: z.literal("about"), props: AboutProps }),
  z.object({ ...base, type: z.literal("contact"), props: ContactProps }),
  z.object({ ...base, type: z.literal("footer"), props: FooterProps }),
  z.object({ ...base, type: z.literal("whatsapp"), props: WhatsAppProps }),
  z.object({ ...base, type: z.literal("booking"), props: BookingProps }),
]);

/* ------------------------------------------------------------------ */
/* Site                                                                */
/* ------------------------------------------------------------------ */

export const SiteSchema = z
  .object({
    id: z.string().min(4).max(32),
    name: z.string().min(1).max(80),
    /** Omitted = English. */
    language: z.enum(SITE_LANGUAGES).optional(),
    theme: ThemeSchema,
    sections: z.array(SectionSchema).max(40),
  })
  .superRefine((site, ctx) => {
    const seen = new Set<string>();
    site.sections.forEach((s, i) => {
      if (seen.has(s.id)) {
        ctx.addIssue({ code: "custom", message: `Duplicate section id "${s.id}"`, path: ["sections", i, "id"] });
      }
      seen.add(s.id);
    });
  });
