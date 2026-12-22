import { beforeEach, describe, expect, it, vi } from "vitest";
import { sampleSite } from "@/lib/sample-site";
import { createFakeDb } from "./helpers/fake-supabase";

const h = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/supabase/admin", () => ({ getSupabaseAdmin: () => h.db, supabaseAdminConfigured: () => true }));
const notify = vi.hoisted(() => ({ notifyOwner: vi.fn(async () => "sent") }));
vi.mock("@/lib/server/notify", () => ({ notifyOwner: notify.notifyOwner, appUrlFrom: () => "https://bolsite.test" }));

const { ContactSchema, MIN_FILL_MS } = await import("@/lib/submission-schema");
const { LIMIT_PER_IP, LIMIT_PER_SITE } = await import("@/lib/server/submissions");
const route = await import("@/app/api/public/sites/[slug]/submissions/route");

const ORIGIN = "http://localhost:3000";
const OWNER = "00000000-0000-4000-8000-00000000000a";
const good = { name: "Ayesha", email: "ayesha@example.com", message: "Do you make eggless cakes?" };

let fake: ReturnType<typeof createFakeDb>;
let projectId: string;

function post(slug: string, fields: Record<string, unknown>, { json = true, ip = "203.0.113.7", origin = ORIGIN }: { json?: boolean; ip?: string; origin?: string | null } = {}) {
  const headers: Record<string, string> = { "x-forwarded-for": ip };
  if (origin) headers.origin = origin;
  if (json) {
    headers["content-type"] = "application/json";
    headers.accept = "application/json";
  } else headers["content-type"] = "application/x-www-form-urlencoded";
  const body = json ? JSON.stringify(fields) : new URLSearchParams(fields as Record<string, string>).toString();
  return route.POST(new Request(`${ORIGIN}/api/public/sites/${slug}/submissions`, { method: "POST", headers, body }), { params: Promise.resolve({ slug }) });
}

beforeEach(() => {
  projectId = crypto.randomUUID();
  const now = new Date().toISOString();
  fake = createFakeDb({
    projects: [
      { id: projectId, owner_id: OWNER, name: "Bakery", site: sampleSite, published_site: sampleSite, slug: "sugar-bakery", published: true, notify_email: true, created_at: now, updated_at: now },
      { id: crypto.randomUUID(), owner_id: OWNER, name: "Draft", site: sampleSite, published_site: null, slug: "draft-site", published: false, created_at: now, updated_at: now },
    ],
    submissions: [],
  });
  h.db = fake.admin;
  notify.notifyOwner.mockClear();
});

describe("contact validation", () => {
  it("needs a name, a message, and an email or a phone", () => {
    expect(ContactSchema.safeParse(good).success).toBe(true);
    expect(ContactSchema.safeParse({ ...good, email: "", phone: "0300 1234567" }).success).toBe(true);
    const neither = ContactSchema.safeParse({ ...good, email: "" });
    expect(neither.success).toBe(false);
    expect(neither.error?.issues[0].message).toBe("emailOrPhone");
    expect(ContactSchema.safeParse({ ...good, name: "  " }).success).toBe(false);
    expect(ContactSchema.safeParse({ ...good, email: "not-an-email" }).success).toBe(false);
    expect(ContactSchema.safeParse({ ...good, phone: "call me" }).success).toBe(false);
    expect(ContactSchema.safeParse({ ...good, message: "x".repeat(2001) }).success).toBe(false);
    expect(ContactSchema.parse({ ...good, extra: "<script>" })).not.toHaveProperty("extra"); // unknown keys dropped
  });
});

describe("POST /api/public/sites/[slug]/submissions", () => {
  it("stores a valid message for a published site, with only a salted hash of the IP", async () => {
    const res = await post("sugar-bakery", { kind: "contact", ...good, _ts: Date.now() - 10_000 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(fake.data.submissions).toHaveLength(1);
    const row = fake.data.submissions[0];
    expect(row).toMatchObject({ project_id: projectId, kind: "contact", data: good });
    expect(row.ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain("203.0.113.7");
  });

  it("emails the owner (after responding) only for real, stored submissions", async () => {
    await post("sugar-bakery", { kind: "contact", ...good, _ts: Date.now() - 10_000 });
    expect(notify.notifyOwner).toHaveBeenCalledTimes(1);
    expect(notify.notifyOwner).toHaveBeenCalledWith(
      expect.objectContaining({ id: fake.data.submissions[0].id, kind: "contact", data: good, site: expect.objectContaining({ projectId, notifyEmail: true }) }),
      { appUrl: "https://bolsite.test" },
    );
    await post("sugar-bakery", { ...good, company: "Spam Corp" }); // spam
    await post("sugar-bakery", { name: "A", message: "Hi" }); // invalid
    await post("draft-site", good); // unpublished
    expect(notify.notifyOwner).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid input with an error code, storing nothing", async () => {
    const missing = await post("sugar-bakery", { name: "A", message: "Hi" });
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ ok: false, error: "emailOrPhone" });
    const bad = await post("sugar-bakery", { ...good, message: "" });
    expect(await bad.json()).toEqual({ ok: false, error: "invalid" });
    expect((await post("sugar-bakery", { ...good, kind: "invoice" })).status).toBe(400);
    expect(fake.data.submissions).toHaveLength(0);
  });

  it("refuses unpublished and unknown sites", async () => {
    for (const slug of ["draft-site", "no-such-site", "Bad Slug"]) {
      const res = await post(slug, good);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ ok: false, error: "notPublished" });
    }
    expect(fake.data.submissions).toHaveLength(0);
  });

  it("drops spam silently: a filled honeypot, or a form sent under 3 s, looks OK to the bot but is not stored", async () => {
    const honeypot = await post("sugar-bakery", { ...good, company: "Spam Corp" });
    expect(await honeypot.json()).toEqual({ ok: true });
    const tooFast = await post("sugar-bakery", { ...good, _ts: Date.now() - (MIN_FILL_MS - 500) });
    expect(await tooFast.json()).toEqual({ ok: true });
    expect(fake.data.submissions).toHaveLength(0);
  });

  it(`rate limits: ${LIMIT_PER_IP} per IP per 10 minutes`, async () => {
    for (let i = 0; i < LIMIT_PER_IP; i++) expect((await post("sugar-bakery", good)).status).toBe(200);
    const sixth = await post("sugar-bakery", good);
    expect(sixth.status).toBe(429);
    expect(await sixth.json()).toEqual({ ok: false, error: "rateLimited" });
    expect((await post("sugar-bakery", good, { ip: "198.51.100.9" })).status).toBe(200); // another visitor is fine
    // Older than 10 minutes no longer counts.
    for (const row of fake.data.submissions) row.created_at = new Date(Date.now() - 11 * 60_000).toISOString();
    expect((await post("sugar-bakery", good)).status).toBe(200);
  });

  it(`rate limits: ${LIMIT_PER_SITE} per site per day`, async () => {
    const recent = new Date(Date.now() - 60 * 60_000).toISOString();
    for (let i = 0; i < LIMIT_PER_SITE; i++) {
      fake.data.submissions.push({ id: crypto.randomUUID(), project_id: projectId, kind: "contact", data: good, ip_hash: `h${i}`, created_at: recent, status: "new" });
    }
    expect((await post("sugar-bakery", good, { ip: "192.0.2.1" })).status).toBe(429);
  });

  it("works without JavaScript: a form post redirects back with ?sent=1 (or sent=0&error=…)", async () => {
    const ok = await post("sugar-bakery", { ...good, kind: "contact" }, { json: false });
    expect(ok.status).toBe(303);
    expect(ok.headers.get("location")).toBe(`${ORIGIN}/s/sugar-bakery?sent=1#contact`);
    const bad = await post("sugar-bakery", { name: "A", message: "Hi" }, { json: false });
    expect(bad.headers.get("location")).toBe(`${ORIGIN}/s/sugar-bakery?sent=0&error=emailOrPhone#contact`);
    // Exported HTML files post from elsewhere (or a file:// "null" origin): allowed for plain form posts.
    expect((await post("sugar-bakery", good, { json: false, origin: "null", ip: "192.0.2.50" })).status).toBe(303);
  });

  it("CORS: fetch with JSON from another origin is refused, and no Allow-Origin header is ever sent", async () => {
    const res = await post("sugar-bakery", good, { origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
    expect(fake.data.submissions).toHaveLength(0);
  });

  it("refuses odd bodies: wrong content type, oversized, not an object", async () => {
    const plain = await route.POST(new Request(`${ORIGIN}/api/public/sites/sugar-bakery/submissions`, { method: "POST", headers: { "content-type": "text/plain" }, body: "hi" }), {
      params: Promise.resolve({ slug: "sugar-bakery" }),
    });
    expect(plain.status).toBe(415);
    expect((await post("sugar-bakery", { ...good, message: "x".repeat(25_000) })).status).toBe(413);
    const arr = await route.POST(
      new Request(`${ORIGIN}/api/public/sites/sugar-bakery/submissions`, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN }, body: "[1,2]" }),
      { params: Promise.resolve({ slug: "sugar-bakery" }) },
    );
    expect(arr.status).toBe(400);
  });
});
