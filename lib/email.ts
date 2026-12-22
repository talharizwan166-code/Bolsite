import "server-only";

/**
 * The ONLY file that talks to the email provider (Resend, plain fetch, no SDK). Swap providers here.
 *
 * Without your own domain, Resend sends only from onboarding@resend.dev and only to the address of your
 * Resend account (fine for testing). With a verified domain, set EMAIL_FROM, e.g. "BolSite <hello@bolsite.pk>".
 */

const RESEND_URL = "https://api.resend.com/emails";
const DEFAULT_FROM = "BolSite <onboarding@resend.dev>";

export type EmailMessage = { to: string; subject: string; html: string; text: string; replyTo?: string };
export type SendResult = { ok: true; id: string } | { ok: false; error: string };

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY);
}

export async function sendEmail({ to, subject, html, text, replyTo }: EmailMessage, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "RESEND_API_KEY is not set" };
  try {
    const res = await fetchImpl(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || DEFAULT_FROM,
        to: [to],
        subject,
        html,
        text,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (!res.ok) return { ok: false, error: `Resend ${res.status}: ${body.message ?? body.name ?? "request failed"}` };
    return { ok: true, id: body.id ?? "" };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
