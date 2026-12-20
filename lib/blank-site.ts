import type { Operation } from "@/lib/operations";
import type { Theme } from "@/types/site";

export const BLANK_THEME: Theme = {
  primary: "#4F46E5",
  secondary: "#E0E7FF",
  background: "#FFFFFF",
  text: "#111827",
  font: "inter",
  radius: "md",
};

/** The operation that starts a new, empty site (undoable, like every other edit). */
export const newSiteOperation = (name = "Untitled site"): Operation => ({
  op: "create_site",
  args: { name, theme: BLANK_THEME, sections: [] },
});
