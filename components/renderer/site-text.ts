import { createContext, useContext } from "react";
import type { SiteLanguage } from "@/types/site";

/** Fixed words the renderer adds around the user's content (eyebrows, form labels), per site language. */
const SITE_TEXT = {
  en: {
    menu: "Menu",
    reviews: "Reviews",
    fiveStars: "5 stars",
    aboutUs: "About us",
    contact: "Contact",
    email: "Email",
    phone: "Phone",
    address: "Address",
    yourName: "Your name",
    message: "How can we help?",
    send: "Send message",
    empty: "This site has no sections yet.",
  },
  ur: {
    menu: "مینو",
    reviews: "آراء",
    fiveStars: "پانچ ستارے",
    aboutUs: "ہمارے بارے میں",
    contact: "رابطہ",
    email: "ای میل",
    phone: "فون",
    address: "پتہ",
    yourName: "آپ کا نام",
    message: "ہم آپ کی کیا مدد کر سکتے ہیں؟",
    send: "پیغام بھیجیں",
    empty: "اس ویب سائٹ میں ابھی کوئی حصہ نہیں۔",
  },
} satisfies Record<SiteLanguage, Record<string, string>>;

export type SiteText = (typeof SITE_TEXT)["en"];

export const SiteLanguageContext = createContext<SiteLanguage>("en");

/** The fixed renderer words in the current site's language. */
export function useSiteText(): SiteText {
  return SITE_TEXT[useContext(SiteLanguageContext)];
}

export function siteText(language: SiteLanguage): SiteText {
  return SITE_TEXT[language];
}
