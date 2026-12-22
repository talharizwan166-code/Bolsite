"use client";

import type { ReactNode } from "react";
import { EditorMarksContext, FormEndpointContext } from "./interaction";

/**
 * Published pages are Server Components; their client islands (Typed, ContactForm) still read context.
 * This provider tells them "not the editor" (no data-field attributes, real form submit) and where forms post.
 */
export function PublishedMarks({ formEndpoint, children }: { formEndpoint: string; children: ReactNode }) {
  return (
    <EditorMarksContext value={false}>
      <FormEndpointContext value={formEndpoint}>{children}</FormEndpointContext>
    </EditorMarksContext>
  );
}
