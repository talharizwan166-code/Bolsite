import { z } from "zod";

/**
 * What visitors of a published site can send (contact now; order and booking in Prompt 12.1).
 * Shared by the form (field names) and the public API (validation). Lengths are hard limits.
 */

export const SUBMISSION_KINDS = ["contact", "order", "booking"] as const;
export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];

/** Hidden field that people never see or fill; bots that fill every input get silently dropped. */
export const HONEYPOT_FIELD = "company";
/** Hidden field set by the page's script when the form appears (epoch ms), for the minimum fill time. */
export const STARTED_FIELD = "_ts";
/** Faster than this between the form appearing and submit = a bot. */
export const MIN_FILL_MS = 3000;

const trimmed = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  trimmed(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const ContactSchema = z
  .object({
    name: trimmed(80).min(1, "name"),
    email: optionalText(254).pipe(z.email("email").optional()),
    phone: optionalText(30).pipe(z.string().regex(/^[+\d][\d\s()-]{5,29}$/, "phone").optional()),
    message: trimmed(2000).min(1, "message"),
  })
  .refine((d) => d.email || d.phone, { message: "emailOrPhone", path: ["email"] });

export type ContactData = z.infer<typeof ContactSchema>;

/** Why a submission was refused, as a short code the form turns into words in the site's language. */
export type SubmissionError = "invalid" | "emailOrPhone" | "rateLimited" | "notPublished" | "server";

/** Kind → schema. Order and booking are added in Prompt 12.1. */
export const SCHEMAS: Partial<Record<SubmissionKind, z.ZodType>> = { contact: ContactSchema };
