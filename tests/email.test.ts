import { afterEach, describe, expect, it, vi } from "vitest";
import { escapeHtml, oneLine, submissionEmail, submissionSubject } from "@/lib/email-template";
import { sendEmail } from "@/lib/email";
import { notifyOwner } from "@/lib/server/notify";
import type { SiteRef } from "@/lib/server/submissions";

const CREATED = Date.UTC(2026, 11, 22, 9, 30); // 22 Dec 2026, 14:30 PKT
const data = { name: "Ayesha Khan", email: "ayesha@example.com", phone: "0300 1234567", message: "Do you make eggless cakes?\nFor 20 people." };

describe("submissionEmail (snapshot)", () => {
  it("English site", () => {
    expect(submissionEmail({ siteName: "Sugar & Crumb", language: "en", kind: "contact", data, inboxUrl: "https://bolsite.app/inbox?item=abc", createdAt: CREATED })).toMatchSnapshot();
  });
  it("Urdu site: bilingual subject", () => {
    const email = submissionEmail({ siteName: "میٹھا گھر", language: "ur", kind: "contact", data, inboxUrl: "https://bolsite.app/inbox?item=abc", createdAt: CREATED });
    expect(email.subject).toBe("آپ کی ویب سائٹ میٹھا گھر سے نیا پیغام · New message from your website میٹھا گھر");
    expect(email).toMatchSnapshot();
  });
});

describe("email safety", () => {
  it("escapes everything a visitor typed", () => {
    const email = submissionEmail({
      siteName: "<b>Shop</b>",
      language: "en",
      kind: "contact",
      data: { name: '<img src=x onerror="alert(1)">', email: "a@b.co", message: "<script>steal()</script> & more" },
      inboxUrl: "https://bolsite.app/inbox?item=1&x=\"",
      createdAt: CREATED,
    });
    expect(email.html).not.toContain("<script>");
    expect(email.html).not.toContain("<img");
    expect(email.html).toContain("&lt;script&gt;steal()&lt;/script&gt; &amp; more");
    expect(email.html).toContain('href="https://bolsite.app/inbox?item=1&amp;x=&quot;"');
    expect(escapeHtml(`'"`)).toBe("&#39;&quot;");
  });
  it("keeps the subject on one line (no header injection) and short", () => {
    expect(submissionSubject("contact", "Shop\r\nBcc: evil@example.com", "en")).toBe("New message from your website Shop Bcc: evil@example.com");
    expect(oneLine("x".repeat(400)).length).toBe(150);
  });
  it("has a subject per kind", () => {
    expect(submissionSubject("order", "Cafe", "en")).toBe("New order from your website Cafe");
    expect(submissionSubject("booking", "Salon", "en")).toBe("New booking from your website Salon");
  });
  it("omits details that were not given", () => {
    const email = submissionEmail({ siteName: "Cafe", language: "en", kind: "contact", data: { name: "Ali", phone: "0300 1112223", message: "Hi" }, inboxUrl: "https://x/inbox", createdAt: CREATED });
    expect(email.text).not.toContain("Email:");
    expect(email.text).toContain("Phone: 0300 1112223");
  });
});

describe("sendEmail (Resend over fetch)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("posts to Resend with the key as a Bearer token and returns the id", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("EMAIL_FROM", "");
    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => Response.json({ id: "email_1" }));
    const result = await sendEmail({ to: "owner@example.com", subject: "S", html: "<p>h</p>", text: "t", replyTo: "v@example.com" }, fetchMock as unknown as typeof fetch);
    expect(result).toEqual({ ok: true, id: "email_1" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer re_test_key");
    expect(JSON.parse(String(init?.body))).toEqual({
      from: "BolSite <onboarding@resend.dev>",
      to: ["owner@example.com"],
      subject: "S",
      html: "<p>h</p>",
      text: "t",
      reply_to: "v@example.com",
    });
  });

  it("reports Resend errors and a missing key without throwing", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    const failing = vi.fn(async () => Response.json({ message: "You can only send testing emails to your own email address" }, { status: 403 }));
    expect(await sendEmail({ to: "x@example.com", subject: "S", html: "", text: "" }, failing as unknown as typeof fetch)).toEqual({
      ok: false,
      error: "Resend 403: You can only send testing emails to your own email address",
    });
    vi.stubEnv("RESEND_API_KEY", "");
    expect((await sendEmail({ to: "x@example.com", subject: "S", html: "", text: "" })).ok).toBe(false);
  });
});

describe("notifyOwner", () => {
  const site: SiteRef = { projectId: "p1", ownerId: "u1", name: "Sugar & Crumb", language: "en", notifyEmail: true };
  const input = { id: "sub-1", site, kind: "contact" as const, data, createdAt: CREATED };

  it("emails the owner with a link to the message and the visitor as reply-to", async () => {
    const send = vi.fn(async () => ({ ok: true as const, id: "e1" }));
    const outcome = await notifyOwner(input, { appUrl: "https://bolsite.app", ownerEmail: async () => "owner@example.com", send });
    expect(outcome).toBe("sent");
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: "owner@example.com", replyTo: "ayesha@example.com", subject: "New message from your website Sugar & Crumb" }));
    expect((send.mock.calls[0] as unknown as [{ html: string }])[0].html).toContain("https://bolsite.app/inbox?item=sub-1");
  });

  it("does nothing when notifications are off for the project", async () => {
    const send = vi.fn();
    expect(await notifyOwner({ ...input, site: { ...site, notifyEmail: false } }, { appUrl: "x", ownerEmail: async () => "o@example.com", send })).toBe("off");
    expect(send).not.toHaveBeenCalled();
  });

  it("logs and swallows failures", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await notifyOwner(input, { appUrl: "x", ownerEmail: async () => "o@example.com", send: async () => ({ ok: false, error: "Resend 500: boom" }) })).toBe("failed");
    expect(await notifyOwner(input, { appUrl: "x", ownerEmail: async () => { throw new Error("auth down"); } })).toBe("failed");
    expect(error).toHaveBeenCalledTimes(2);
    expect(String(error.mock.calls[0][0])).not.toContain("ayesha"); // no personal data in logs
    error.mockRestore();
  });
});
