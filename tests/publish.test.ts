import { beforeEach, describe, expect, it, vi } from "vitest";
import { sampleSite } from "@/lib/sample-site";
import type { SiteSchema } from "@/types/site";
import { createFakeDb } from "./helpers/fake-supabase";

const h = vi.hoisted(() => ({ user: null as { id: string } | null, db: null as unknown, revalidated: [] as string[] }));
vi.mock("@/lib/supabase/server", () => ({ getCurrentUser: async () => h.user }));
vi.mock("@/lib/supabase/admin", () => ({ getSupabaseAdmin: () => h.db, supabaseAdminConfigured: () => true }));
vi.mock("next/cache", () => ({
  revalidateTag: (tag: string) => h.revalidated.push(tag),
  cacheTag: () => {},
  cacheLife: () => {},
}));

const { checkSlug, normalizeSlugInput, suggestSlug } = await import("@/lib/slug");
const { canonicalJson, liveState } = await import("@/lib/publish-state");
const publishRoute = await import("@/app/api/projects/[id]/publish/route");
const slugRoute = await import("@/app/api/slugs/[slug]/route");
const { getPublishedSite } = await import("@/lib/server/published-site");
const { rowToProject } = await import("@/lib/project-schema");

const ALICE = "00000000-0000-4000-8000-00000000000a";
const BOB = "00000000-0000-4000-8000-00000000000b";

/* ------------------------------------------------------------------ */

describe("slug validation", () => {
  it("accepts lowercase letters, numbers and single inner dashes, 3-40 chars", () => {
    for (const ok of ["abc", "sugar-and-crumb", "bakery-2024", "a1b", "x".repeat(40)]) expect(checkSlug(ok)).toEqual({ ok: true });
  });
  it("rejects the rest with a reason", () => {
    expect(checkSlug("ab")).toEqual({ ok: false, reason: "short" });
    expect(checkSlug("x".repeat(41))).toEqual({ ok: false, reason: "long" });
    for (const bad of ["Bakery", "-bakery", "bakery-", "two--dashes", "with space", "ur_du", "بیکری", "café"]) {
      expect(checkSlug(bad)).toMatchObject({ ok: false, reason: "format" });
    }
    for (const reserved of ["admin", "api", "login", "editor", "inbox"]) expect(checkSlug(reserved)).toEqual({ ok: false, reason: "reserved" });
  });
  it("normalizes typing and suggests from the site name", () => {
    expect(normalizeSlugInput("Sugar & Crumb_Bakery!")).toBe("sugar-and-crumb-bakery");
    expect(normalizeSlugInput("a  --  b")).toBe("a-b");
    expect(suggestSlug("Sugar & Crumb Bakery")).toBe("sugar-and-crumb-bakery");
    expect(suggestSlug("میٹھی بیکری")).toBe("my-site");
    expect(suggestSlug("Admin")).toBe("my-site");
    expect(checkSlug(suggestSlug("A very long bakery name that goes on and on forever"))).toEqual({ ok: true });
  });
});

describe("live state (Live / Changes not published)", () => {
  it("compares sites by value, ignoring key order (jsonb reorders keys)", () => {
    expect(canonicalJson({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: undefined } })).toBe('{"a":{"d":[1,{"y":2,"z":1}]},"b":1}');
    const reordered = JSON.parse(canonicalJson(sampleSite)) as SiteSchema;
    const publish = { slug: "x-site", published: true, publishedAt: 1, publishedSite: reordered };
    expect(liveState(publish, sampleSite)).toBe("live");
    expect(liveState(publish, { ...sampleSite, name: "Changed" })).toBe("changes");
    expect(liveState({ ...publish, published: false, publishedSite: null }, sampleSite)).toBe("unpublished");
    expect(liveState(undefined, sampleSite)).toBe("unpublished");
  });
});

/* ------------------------------------------------------------------ */

describe("publish / unpublish API (mocked Supabase)", () => {
  let fake: ReturnType<typeof createFakeDb>;
  const now = new Date().toISOString();
  const addProject = (owner: string, name: string, extra: Record<string, unknown> = {}) => {
    const id = crypto.randomUUID();
    fake.data.projects.push({ id, owner_id: owner, name, site: { ...sampleSite, name }, created_at: now, updated_at: now, slug: null, published: false, published_site: null, published_at: null, ...extra });
    return id;
  };
  const publish = (id: string, slug: string) =>
    publishRoute.POST(new Request(`http://localhost/api/projects/${id}/publish`, { method: "POST", body: JSON.stringify({ slug }) }), { params: Promise.resolve({ id }) });
  const unpublish = (id: string) => publishRoute.DELETE(new Request(`http://localhost/api/projects/${id}/publish`, { method: "DELETE" }), { params: Promise.resolve({ id }) });
  const available = (slug: string, project = "") =>
    slugRoute.GET(new Request(`http://localhost/api/slugs/${slug}?project=${project}`), { params: Promise.resolve({ slug }) }).then((r) => r.json());

  beforeEach(() => {
    fake = createFakeDb({ projects: [] });
    h.db = fake.admin;
    h.user = { id: ALICE };
    h.revalidated = [];
  });

  it("publishes a snapshot of the SAVED site and refreshes the cached page", async () => {
    const id = addProject(ALICE, "Sugar & Crumb");
    const res = await publish(id, "sugar-and-crumb");
    expect(res.status).toBe(200);
    const { publish: info } = await res.json();
    expect(info).toMatchObject({ slug: "sugar-and-crumb", published: true });
    expect(info.publishedSite.name).toBe("Sugar & Crumb");
    expect(h.revalidated).toEqual(["published-site:sugar-and-crumb"]);

    // Later edits change `site` only; the public read still returns the snapshot.
    fake.data.projects[0].site = { ...sampleSite, name: "Draft edit" };
    const live = await getPublishedSite("sugar-and-crumb");
    expect(live?.site.name).toBe("Sugar & Crumb");
    expect(rowToProject(fake.data.projects[0] as never)?.publish?.published).toBe(true);
  });

  it("rejects bad, reserved and taken addresses", async () => {
    const mine = addProject(ALICE, "Mine");
    addProject(BOB, "Bob's", { slug: "bobs-bakery", published: true, published_site: sampleSite, published_at: now });
    expect((await publish(mine, "Bad Slug")).status).toBe(400);
    expect((await publish(mine, "admin")).status).toBe(400);
    const taken = await publish(mine, "bobs-bakery");
    expect(taken.status).toBe(409);
    expect(await taken.json()).toMatchObject({ reason: "taken" });
    expect(fake.data.projects.find((p) => p.id === mine)?.published).toBe(false);
  });

  it("live availability: free, taken, invalid, and a project's own slug counts as free", async () => {
    const mine = addProject(ALICE, "Mine", { slug: "my-bakery" });
    addProject(BOB, "Bob's", { slug: "bobs-bakery" });
    expect(await available("fresh-name")).toEqual({ available: true });
    expect(await available("bobs-bakery", mine)).toEqual({ available: false, reason: "taken" });
    expect(await available("my-bakery", mine)).toEqual({ available: true });
    expect(await available("api")).toEqual({ available: false, reason: "reserved" });
    h.user = null;
    expect((await slugRoute.GET(new Request("http://localhost/api/slugs/x-y-z"), { params: Promise.resolve({ slug: "x-y-z" }) })).status).toBe(401);
  });

  it("unpublish takes the site offline (404) but keeps the address reserved", async () => {
    const id = addProject(ALICE, "Bakery");
    await publish(id, "bakery-live");
    expect(await getPublishedSite("bakery-live")).not.toBeNull();
    h.revalidated = [];

    const res = await unpublish(id);
    expect(res.status).toBe(200);
    expect(h.revalidated).toEqual(["published-site:bakery-live"]);
    expect(await getPublishedSite("bakery-live")).toBeNull();
    expect(fake.data.projects[0]).toMatchObject({ slug: "bakery-live", published: false, published_site: null });
    expect(await available("bakery-live", crypto.randomUUID())).toEqual({ available: false, reason: "taken" });
  });

  it("changing the address refreshes both the old and the new page", async () => {
    const id = addProject(ALICE, "Bakery");
    await publish(id, "old-name");
    h.revalidated = [];
    await publish(id, "new-name");
    expect(h.revalidated.sort()).toEqual(["published-site:new-name", "published-site:old-name"]);
    expect(await getPublishedSite("old-name")).toBeNull();
    expect(await getPublishedSite("new-name")).not.toBeNull();
  });

  it("only the owner can publish or unpublish, and signed-out users cannot at all", async () => {
    const id = addProject(ALICE, "Alice's");
    h.user = { id: BOB };
    expect((await publish(id, "stolen-site")).status).toBe(404);
    await (h.user = { id: ALICE }, publish(id, "alices-site"));
    h.user = { id: BOB };
    expect((await unpublish(id)).status).toBe(404);
    expect(await getPublishedSite("alices-site")).not.toBeNull();
    h.user = null;
    expect((await publish(id, "another-one")).status).toBe(401);
  });

  it("public reads return only published rows, never drafts or unknown slugs", async () => {
    addProject(ALICE, "Draft only", { slug: "draft-only" });
    expect(await getPublishedSite("draft-only")).toBeNull();
    expect(await getPublishedSite("does-not-exist")).toBeNull();
    expect(await getPublishedSite("__bolsite_placeholder__")).toBeNull();
  });
});
