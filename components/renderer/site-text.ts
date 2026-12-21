import { createContext, useContext } from "react";
import type { SiteLanguage } from "@/types/site";
import { SITE_TEXT, type SiteText } from "./site-words";

/** Editor (client) access to the site words through context. Server code imports ./site-words directly. */
export { siteText, type SiteText } from "./site-words";

export const SiteLanguageContext = createContext<SiteLanguage>("en");

/** The fixed renderer words in the current site language. */
export function useSiteText(): SiteText {
  return SITE_TEXT[useContext(SiteLanguageContext)];
}
