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
export type SubmissionError = "invalid" | "emailOrPhone" | "rateLimited" | "notPublished" | "server" | "slotTaken" | "unavailable";

const PHONE = /^[+\d][\d\s()-]{5,29}$/;
const SectionRef = z.string().trim().min(1).max(32);
/** Accepts true/"true"/"1"/"on" (form fields) as true. */
const Flag = z.union([z.boolean(), z.string()]).transform((v) => v === true || v === "true" || v === "1" || v === "on");

/**
 * An order as the browser sends it: WHICH items and how many. Prices and the total are NEVER taken from the
 * browser: the server prices the order from the published menu (lib/order.ts priceOrder).
 */
export const OrderRequestSchema = z
  .object({
    section: SectionRef,
    items: z.array(z.object({ index: z.number().int().min(0).max(29), qty: z.number().int().min(1).max(50) })).min(1).max(30),
    name: trimmed(80).min(1, "name"),
    phone: trimmed(30).regex(PHONE, "phone"),
    pickup: Flag,
    address: optionalText(300),
    note: optionalText(500),
  })
  .refine((o) => o.pickup || o.address, { message: "address", path: ["address"] });
export type OrderRequest = z.infer<typeof OrderRequestSchema>;

/** A booking request: which service, date and start time (checked again on the server against free slots). */
export const BookingRequestSchema = z.object({
  section: SectionRef,
  service: z.coerce.number().int().min(0).max(19),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date"),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "time"),
  name: trimmed(80).min(1, "name"),
  phone: trimmed(30).regex(PHONE, "phone"),
  note: optionalText(500),
});
export type BookingRequest = z.infer<typeof BookingRequestSchema>;

/** Kind → schema of what the browser sends. */
export const SCHEMAS: Record<SubmissionKind, z.ZodType> = { contact: ContactSchema, order: OrderRequestSchema, booking: BookingRequestSchema };
