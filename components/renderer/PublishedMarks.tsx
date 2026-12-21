"use client";

import type { ReactNode } from "react";
import { EditorMarksContext } from "./interaction";

/**
 * Published pages are Server Components; their client islands (Typed, ContactForm) still read
 * EditorMarksContext. This provider tells them "not the editor": no data-field attributes, real form submit.
 */
export function PublishedMarks({ children }: { children: ReactNode }) {
  return <EditorMarksContext value={false}>{children}</EditorMarksContext>;
}
