import type { z } from "zod";
import type {
  FONT_KEYS,
  HEADING_SIZES,
  LOGO_SIZES,
  RADIUS_KEYS,
  SITE_LANGUAGES,
  SectionSchema,
  SectionStyleSchema,
  SiteSchema as SiteSchemaZod,
  ThemeSchema,
} from "@/lib/schema";

export type SiteSchema = z.infer<typeof SiteSchemaZod>;
export type Theme = z.infer<typeof ThemeSchema>;
export type Section = z.infer<typeof SectionSchema>;
export type SectionStyle = z.infer<typeof SectionStyleSchema>;
export type SectionType = Section["type"];

/** Narrow a Section by its type, e.g. SectionOf<"hero">. */
export type SectionOf<T extends SectionType> = Extract<Section, { type: T }>;
export type PropsOf<T extends SectionType> = SectionOf<T>["props"];

export type FontKey = (typeof FONT_KEYS)[number];
export type RadiusKey = (typeof RADIUS_KEYS)[number];
export type LogoSize = (typeof LOGO_SIZES)[number];
export type HeadingSize = (typeof HEADING_SIZES)[number];

export type DeviceMode = "desktop" | "mobile";
export type SiteLanguage = (typeof SITE_LANGUAGES)[number];
