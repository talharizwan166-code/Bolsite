import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeDb } from "./helpers/fake-supabase";

/** Modules that read their configuration when they load: imported fresh for each environment. */

const fake = createFakeDb({ projects: [{ id: "p1", slug: "bakery", published: true, owner_id: "o" }] });
const createClient = vi.fn(() => fake.admin);
vi.mock("@supabase/supabase-js", () => ({ createClient }));
const createBrowserClient = vi.fn(() => fake.admin);
vi.mock("@supabase/ssr", () => ({ createBrowserClient }));

const configure = (on: boolean) => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", on ? "https://db.example" : "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", on ? "anon" : "");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", on ? "service" : "");
};
beforeEach(() => {
  vi.resetModules();
  createClient.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Supabase admin client", () => {
  it("is loud when the key is missing, and created once when it is set", async () => {
    configure(false);
    let admin = await import("@/lib/supabase/admin");
    expect(admin.supabaseAdminConfigured()).toBe(false);
    expect(() => admin.getSupabaseAdmin()).toThrow(/not configured/);
    vi.resetModules();
    configure(true);
    admin = await import("@/lib/supabase/admin");
    expect(admin.getSupabaseAdmin()).toBe(admin.getSupabaseAdmin());
    expect(createClient).toHaveBeenCalledTimes(1);
  });
});

describe("publishedSlugExists (real 404s for /s/<slug>)", () => {
  it("true, false, or null when it cannot be checked", async () => {
    configure(true);
    const { publishedSlugExists, NOT_FOUND_HTML } = await import("@/lib/server/published-exists");
    expect(await publishedSlugExists("NOT VALID")).toBe(false);
    expect(await publishedSlugExists("missing-shop")).toBe(false);
    expect(await publishedSlugExists("bakery")).toBe(true);
    fake.failNextWith("down");
    expect(await publishedSlugExists("bakery")).toBe(true); // remembered for a minute, so no query
    expect(await publishedSlugExists("other-shop")).toBeNull();
    expect(NOT_FOUND_HTML).toContain("noindex");
  });

  it("null when Supabase is not configured", async () => {
    configure(false);
    const { publishedSlugExists } = await import("@/lib/server/published-exists");
    expect(await publishedSlugExists("bakery")).toBeNull();
  });
});

describe("sign-in methods", () => {
  it("asks Supabase, and falls back to email only", async () => {
    configure(true);
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    const { getAuthProviders } = await import("@/lib/auth/providers");
    fetchMock.mockResolvedValueOnce(Response.json({ external: { email: true, google: true } }));
    expect(await getAuthProviders()).toEqual({ configured: true, email: true, google: true });
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    expect(await getAuthProviders()).toEqual({ configured: true, email: true, google: false });
  });

  it("local-only mode: no sign-in, projects stay in this browser", async () => {
    configure(false);
    const { getAuthProviders } = await import("@/lib/auth/providers");
    expect(await getAuthProviders()).toEqual({ configured: false, email: false, google: false });
    const { repoFor } = await import("@/lib/active-repo");
    expect(repoFor("local-only").kind).toBe("local");
    expect(repoFor("signed-in").kind).toBe("local");
  });
});

describe("which project store is used", () => {
  it("signed in = cloud, signed out = this browser, and it waits while sign-in is loading", async () => {
    configure(true);
    const { repoFor, whenRepoReady } = await import("@/lib/active-repo");
    const { useAuthStore } = await import("@/lib/auth/use-auth");
    expect(repoFor("signed-in").kind).toBe("cloud");
    expect(repoFor("signed-out").kind).toBe("local");
    const ready = whenRepoReady();
    useAuthStore.setState({ status: "loading", user: null });
    useAuthStore.setState({ status: "signed-in", user: { id: "u", email: "a@example.com" } });
    expect((await ready).kind).toBe("cloud");
    expect((await whenRepoReady()).kind).toBe("cloud");
  });
});
