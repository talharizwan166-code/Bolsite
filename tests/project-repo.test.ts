import { beforeEach, describe, expect, it, vi } from "vitest";
import { sampleSite } from "@/lib/sample-site";
import type { Project } from "@/lib/project-schema";
import type { SiteSchema } from "@/types/site";
import { createFakeDb } from "./helpers/fake-supabase";

/* ---------- mocks: IndexedDB (in memory), the signed-in user, the service-role client ---------- */

const h = vi.hoisted(() => ({
  idb: new Map<string, unknown>(),
  storageBlocked: false,
  user: null as { id: string } | null,
  db: null as unknown,
}));

vi.mock("@/lib/projects", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/projects")>();
  const ok = () => !h.storageBlocked;
  return {
    ...real,
    listProjects: async () => (ok() ? ([...h.idb.values()] as Project[]).sort((a, b) => b.updatedAt - a.updatedAt) : []),
    getProject: async (id: string) => (ok() ? ((h.idb.get(id) as Project | undefined) ?? null) : null),
    saveProject: async (p: Project) => (ok() ? (h.idb.set(p.id, structuredClone(p)), true) : false),
    deleteProject: async (id: string) => (ok() ? h.idb.delete(id) : false),
  };
});
vi.mock("@/lib/supabase/server", () => ({ getCurrentUser: async () => h.user }));
vi.mock("@/lib/supabase/admin", () => ({ getSupabaseAdmin: () => h.db, supabaseAdminConfigured: () => true }));

const { createCloudRepo, createLocalRepo, RepoError } = await import("@/lib/project-repo");
const createRoute = await import("@/app/api/projects/route");
const idRoute = await import("@/app/api/projects/[id]/route");
const { uploadLocalProjects } = await import("@/lib/upload-local");

/** fetch → the real route handlers (with the mocked user and service-role client). */
const routeFetch: typeof fetch = async (input, init) => {
  const path = String(input);
  const request = new Request(`http://localhost${path}`, init);
  if (path === "/api/projects") return createRoute.POST(request);
  const id = path.replace("/api/projects/", "");
  return idRoute.PUT(request, { params: Promise.resolve({ id }) });
};

const site = (name: string): SiteSchema => ({ ...sampleSite, name });
const ALICE = "00000000-0000-4000-8000-00000000000a";
const BOB = "00000000-0000-4000-8000-00000000000b";

/* ------------------------------------------------------------------ */

describe("LocalRepo (IndexedDB)", () => {
  beforeEach(() => {
    h.idb.clear();
    h.storageBlocked = false;
  });

  it("creates, lists newest first, gets and deletes", async () => {
    const repo = createLocalRepo();
    const a = (await repo.create(site("A")))!;
    const b = (await repo.save({ ...(await repo.create(site("B")))! })).ok;
    expect(b).toBe(true);
    expect((await repo.list()).map((p) => p.name)).toEqual(["B", "A"]);
    expect((await repo.get(a.id))?.name).toBe("A");
    expect(await repo.delete(a.id)).toBe(true);
    expect(await repo.get(a.id)).toBeNull();
  });

  it("save bumps updatedAt and renames from the site name", async () => {
    const repo = createLocalRepo();
    const p = (await repo.create(site("Old")))!;
    const r = await repo.save({ ...p, site: site("New name") });
    expect(r.ok && r.project.name).toBe("New name");
    expect(r.ok && r.project.updatedAt).toBeGreaterThan(p.updatedAt);
  });

  it("detects a save from another tab (conflict), and Keep mine (force) overwrites it", async () => {
    const repo = createLocalRepo();
    const loaded = (await repo.create(site("Shared")))!; // both tabs loaded this version
    const otherTab = await repo.save({ ...loaded, site: site("Other tab") });
    expect(otherTab.ok).toBe(true);

    const mine = await repo.save({ ...loaded, site: site("This tab") });
    expect(mine).toEqual({ ok: false, reason: "conflict", serverUpdatedAt: otherTab.ok ? otherTab.project.updatedAt : -1 });

    const forced = await repo.save({ ...loaded, site: site("This tab") }, { force: true });
    expect(forced.ok).toBe(true);
    expect((await repo.get(loaded.id))?.name).toBe("This tab");
  });

  it("duplicates as a new project named (copy)", async () => {
    const repo = createLocalRepo();
    const p = (await repo.create(site("Bakery")))!;
    const copy = (await repo.duplicate(p))!;
    expect(copy.id).not.toBe(p.id);
    expect(copy.name).toBe("Bakery (copy)");
    expect(copy.site.name).toBe("Bakery (copy)");
  });

  it("reports blocked storage instead of throwing", async () => {
    h.storageBlocked = true;
    const repo = createLocalRepo();
    expect(await repo.create(site("X"))).toBeNull();
    expect(await repo.list()).toEqual([]);
    const p = { id: "prj_x", name: "X", site: site("X"), createdAt: 1, updatedAt: 1 };
    expect(await repo.save(p)).toEqual({ ok: false, reason: "unavailable" });
  });
});

/* ------------------------------------------------------------------ */

describe("CloudRepo (Supabase, mocked) + /api/projects", () => {
  let fake: ReturnType<typeof createFakeDb>;
  const repoAs = (owner: string) => {
    h.user = { id: owner };
    return createCloudRepo({ supabase: fake.as(owner) as never, fetch: routeFetch });
  };

  beforeEach(() => {
    fake = createFakeDb({ projects: [] });
    h.db = fake.admin;
    h.user = null;
  });

  it("creates through the server (uuid, owner = the signed-in user), lists newest first, gets", async () => {
    const repo = repoAs(ALICE);
    const a = (await repo.create(site("Alpha")))!;
    const b = (await repo.create(site("Beta")))!;
    expect(a.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(fake.data.projects.every((r) => r.owner_id === ALICE)).toBe(true);
    await repo.save({ ...a, site: site("Alpha 2") }); // Alpha is now the most recent
    expect((await repo.list()).map((p) => p.name)).toEqual(["Alpha 2", "Beta"]);
    expect((await repo.get(b.id))?.site.name).toBe("Beta");
  });

  it("validates the site with Zod on the server: an invalid site is rejected and nothing is stored", async () => {
    const repo = repoAs(ALICE);
    const p = (await repo.create(site("Valid")))!;
    const evil = { ...site("Evil"), sections: [{ id: "x", type: "evil", props: {} }] } as unknown as SiteSchema;
    const r = await repo.save({ ...p, site: evil });
    expect(r).toMatchObject({ ok: false, reason: "invalid" });
    expect(await repo.create(evil)).toBeNull();
    expect(fake.data.projects).toHaveLength(1);
    expect((fake.data.projects[0].site as SiteSchema).name).toBe("Valid");
  });

  it("returns a conflict when another tab saved first; force (Keep mine) wins", async () => {
    const repo = repoAs(ALICE);
    const loaded = (await repo.create(site("Shared")))!;
    const otherTab = await repo.save({ ...loaded, site: site("Other tab") });
    expect(otherTab.ok).toBe(true);

    const mine = await repo.save({ ...loaded, site: site("This tab") });
    expect(mine).toEqual({ ok: false, reason: "conflict", serverUpdatedAt: otherTab.ok ? otherTab.project.updatedAt : -1 });

    const forced = await repo.save({ ...loaded, site: site("This tab") }, { force: true });
    expect(forced.ok).toBe(true);
    expect((await repo.get(loaded.id))?.name).toBe("This tab");
  });

  it("consecutive saves from the same tab never conflict with themselves", async () => {
    const repo = repoAs(ALICE);
    let p = (await repo.create(site("v0")))!;
    for (let i = 1; i <= 3; i++) {
      const r = await repo.save({ ...p, site: site(`v${i}`) });
      expect(r.ok).toBe(true);
      if (r.ok) p = r.project;
    }
    expect(p.name).toBe("v3");
  });

  it("keeps owners apart: Bob cannot list, read, save or delete Alice's project", async () => {
    const alice = repoAs(ALICE);
    const p = (await alice.create(site("Alice's bakery")))!;

    const bob = repoAs(BOB);
    expect(await bob.list()).toEqual([]);
    expect(await bob.get(p.id)).toBeNull();
    expect(await bob.save({ ...p, site: site("Hacked") })).toMatchObject({ ok: false, reason: "not-found" });
    expect(await bob.save({ ...p, site: site("Hacked") }, { force: true })).toMatchObject({ ok: false, reason: "not-found" });
    await bob.delete(p.id);
    expect(fake.data.projects).toHaveLength(1);
    expect(fake.data.projects[0].name).toBe("Alice's bakery");
  });

  it("refuses writes when signed out, and ids that are not uuids", async () => {
    const repo = repoAs(ALICE);
    const p = (await repo.create(site("X")))!;
    h.user = null;
    expect(await repo.save(p)).toMatchObject({ ok: false, reason: "signed-out" });
    expect(await repo.create(site("Y"))).toBeNull();
    expect(await repo.get("prj_local123")).toBeNull();
    expect(await repo.save({ ...p, id: "prj_local123" })).toMatchObject({ ok: false, reason: "not-found" });
  });

  it("duplicate and delete", async () => {
    const repo = repoAs(ALICE);
    const p = (await repo.create(site("Bakery")))!;
    const copy = (await repo.duplicate(p))!;
    expect(copy.name).toBe("Bakery (copy)");
    expect(await repo.delete(p.id)).toBe(true);
    expect((await repo.list()).map((x) => x.id)).toEqual([copy.id]);
  });

  it("list throws RepoError when Supabase fails (so the editor does not seed a duplicate sample)", async () => {
    const repo = repoAs(ALICE);
    fake.failNextWith("network down");
    await expect(repo.list()).rejects.toBeInstanceOf(RepoError);
  });

  it("skips rows whose site JSON is not valid instead of rendering them", async () => {
    const repo = repoAs(ALICE);
    await repo.create(site("Good"));
    fake.data.projects.push({ id: crypto.randomUUID(), owner_id: ALICE, name: "Bad", site: { nope: true }, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    expect((await repo.list()).map((p) => p.name)).toEqual(["Good"]);
  });

  it("uploads local projects to the account, oldest first, and counts them", async () => {
    const repo = repoAs(ALICE);
    const local: Project[] = [
      { id: "prj_new", name: "Newer", site: site("Newer"), createdAt: 1, updatedAt: 200 },
      { id: "prj_old", name: "Older", site: site("Older"), createdAt: 1, updatedAt: 100 },
    ];
    expect(await uploadLocalProjects(local, repo)).toBe(2);
    expect((await repo.list()).map((p) => p.name)).toEqual(["Newer", "Older"]);
  });
});
