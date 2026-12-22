import { formatMoney } from "@/lib/order";
import type { SubmissionKind } from "@/lib/submission-schema";

/**
 * The "new submission" email to a site owner. Pure (no I/O), so it is snapshot-tested.
 * Everything a visitor typed is HTML-escaped; the subject is one line (no header injection).
 * English body; the subject is bilingual (Urdu first) when the site is in Urdu.
 */

export type EmailContent = { subject: string; html: string; text: string };

export type SubmissionEmailInput = {
  siteName: string;
  language: "en" | "ur";
  kind: SubmissionKind;
  data: Record<string, unknown>;
  inboxUrl: string;
  /** When it arrived (ms). Shown in Pakistan time. */
  createdAt: number;
};

/** {name} = the site name (Urdu puts it mid-sentence: "آپ کی ویب سائٹ X سے نیا پیغام"). */
const SUBJECT: Record<SubmissionKind, { en: string; ur: string }> = {
  contact: { en: "New message from your website {name}", ur: "آپ کی ویب سائٹ {name} سے نیا پیغام" },
  order: { en: "New order from your website {name}", ur: "آپ کی ویب سائٹ {name} سے نیا آرڈر" },
  booking: { en: "New booking from your website {name}", ur: "آپ کی ویب سائٹ {name} سے نئی بکنگ" },
};

const HEADING: Record<SubmissionKind, string> = { contact: "New message", order: "New order", booking: "New booking" };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** One line, no control characters, at most 150 characters. */
export function oneLine(value: string, max = 150): string {
  const flat = value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

/** Label/value rows for the sender details (only fields that were given). */
export function senderRows(data: Record<string, unknown>): [string, string][] {
  const rows: [string, string][] = [];
  for (const [label, key] of [["Name", "name"], ["Email", "email"], ["Phone", "phone"]] as const) {
    const v = str(data[key]);
    if (v) rows.push([label, v]);
  }
  return rows;
}

/**
 * What was ordered or booked: extra label/value rows, and the block shown under them
 * (contact: the message; order: one line per item and the total; booking: the note).
 */
export function detailsOf(kind: SubmissionKind, data: Record<string, unknown>): { rows: [string, string][]; block: string } {
  if (kind === "order") {
    const currency = str(data.currency) || "Rs";
    const items = Array.isArray(data.items) ? (data.items as Record<string, unknown>[]) : [];
    const lines = items.map((i) => `${str(i.qty)} × ${str(i.name)} = ${formatMoney(Number(i.lineTotal) || 0, currency)}`);
    lines.push(`Total: ${formatMoney(Number(data.total) || 0, currency)}`);
    const rows: [string, string][] = [["Fulfilment", data.pickup ? "Pickup" : `Delivery to ${str(data.address)}`]];
    if (str(data.note)) rows.push(["Note", str(data.note)]);
    return { rows, block: lines.join("\n") };
  }
  if (kind === "booking") {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(str(data.date))
      ? new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${str(data.date)}T00:00:00Z`))
      : str(data.date);
    const rows: [string, string][] = [
      ["Service", `${str(data.service)}${str(data.durationMin) ? ` (${str(data.durationMin)} min)` : ""}${str(data.price) ? `, ${str(data.price)}` : ""}`],
      ["Date", day],
      ["Time", `${str(data.time)} (PKT)`],
    ];
    return { rows, block: str(data.note) };
  }
  return { rows: [], block: str(data.message) };
}

export function submissionSubject(kind: SubmissionKind, siteName: string, language: "en" | "ur"): string {
  const name = oneLine(siteName, 80);
  const fill = (template: string) => template.replace("{name}", () => name);
  const en = fill(SUBJECT[kind].en);
  return oneLine(language === "ur" ? `${fill(SUBJECT[kind].ur)} · ${en}` : en, 200);
}

function formatWhen(ms: number): string {
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" }).format(ms) + " (PKT)";
}

export function submissionEmail({ siteName, language, kind, data, inboxUrl, createdAt }: SubmissionEmailInput): EmailContent {
  const subject = submissionSubject(kind, siteName, language);
  const details = detailsOf(kind, data);
  const rows = [...senderRows(data), ...details.rows];
  const message = details.block;
  const when = formatWhen(createdAt);
  const name = oneLine(siteName, 80);

  const text = [
    `${HEADING[kind]} from your website ${name}`,
    when,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    ...(message ? ["", kind === "order" ? "Order:" : kind === "booking" ? "Note:" : "Message:", message] : []),
    "",
    `Open Inbox: ${inboxUrl}`,
    "",
    "You get this email because notifications are on for this site in BolSite. Turn them off in Inbox → Email settings.",
  ].join("\n");

  const e = escapeHtml;
  const rowHtml = rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#6b7280;font-size:14px;white-space:nowrap;vertical-align:top">${e(k)}</td><td style="padding:4px 0;font-size:14px;color:#111827;word-break:break-word" dir="auto">${e(v)}</td></tr>`,
    )
    .join("");
  const messageHtml = message
    ? `<div style="margin-top:16px;padding:14px 16px;border-radius:10px;background:#f6f4fb;color:#111827;font-size:15px;line-height:1.55;white-space:pre-wrap;word-break:break-word" dir="auto">${e(message)}</div>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;border:1px solid #e5e7eb">
<tr><td style="padding:28px 28px 8px">
<p style="margin:0 0 4px;font-size:13px;color:#7c3aed;font-weight:600;letter-spacing:.02em">BolSite</p>
<h1 style="margin:0;font-size:20px;line-height:1.3;color:#111827">${e(HEADING[kind])} from your website <span dir="auto">${e(name)}</span></h1>
<p style="margin:6px 0 0;font-size:13px;color:#6b7280">${e(when)}</p>
</td></tr>
<tr><td style="padding:16px 28px 8px">
<table role="presentation" cellpadding="0" cellspacing="0">${rowHtml}</table>
${messageHtml}
</td></tr>
<tr><td style="padding:20px 28px 28px">
<a href="${e(inboxUrl)}" style="display:inline-block;padding:11px 20px;border-radius:9px;background:#6d28d9;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none">Open Inbox</a>
</td></tr>
</table>
<p style="max-width:560px;margin:14px auto 0;font-size:12px;line-height:1.5;color:#9ca3af;text-align:center">You get this email because notifications are on for this site in BolSite. Turn them off in Inbox → Email settings.</p>
</body>
</html>`;

  return { subject, html, text };
}
