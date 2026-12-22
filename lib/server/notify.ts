import "server-only";
import { submissionEmail } from "@/lib/email-template";
import { sendEmail, type EmailMessage, type SendResult } from "@/lib/email";
import type { SubmissionKind } from "@/lib/submission-schema";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type { SiteRef } from "./submissions";

/**
 * Emails the site owner about a new submission. Runs AFTER the visitor got their response (next/server `after`),
 * so it never slows the form down; failures are logged (without personal data), never thrown.
 */

export type NotifyInput = { id: string; site: SiteRef; kind: SubmissionKind; data: Record<string, unknown>; createdAt: number };

export type NotifyDeps = {
  ownerEmail: (ownerId: string) => Promise<string | null>;
  send: (message: EmailMessage) => Promise<SendResult>;
  appUrl: string;
};

export type NotifyOutcome = "sent" | "off" | "no-email" | "failed";

async function ownerEmailFromAuth(ownerId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin().auth.admin.getUserById(ownerId);
  if (error) throw new Error(error.message);
  return data.user?.email ?? null;
}

/** Public URL of BolSite for links in emails: NEXT_PUBLIC_APP_URL, else the request's own origin. */
export function appUrlFrom(requestUrl: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  return configured || new URL(requestUrl).origin;
}

export async function notifyOwner(input: NotifyInput, deps: Partial<NotifyDeps> & { appUrl: string }): Promise<NotifyOutcome> {
  const { ownerEmail = ownerEmailFromAuth, send = (m) => sendEmail(m), appUrl } = deps;
  if (!input.site.notifyEmail) return "off";
  try {
    const to = await ownerEmail(input.site.ownerId);
    if (!to) return "no-email";
    const inboxUrl = `${appUrl}/inbox?item=${encodeURIComponent(input.id)}`;
    const content = submissionEmail({ siteName: input.site.name, language: input.site.language, kind: input.kind, data: input.data, inboxUrl, createdAt: input.createdAt });
    const visitorEmail = typeof input.data.email === "string" && input.data.email ? input.data.email : undefined;
    const result = await send({ to, ...content, replyTo: visitorEmail });
    if (!result.ok) {
      console.error(`[email] submission ${input.id}: ${result.error}`);
      return "failed";
    }
    return "sent";
  } catch (err) {
    console.error(`[email] submission ${input.id}:`, err instanceof Error ? err.message : err);
    return "failed";
  }
}
