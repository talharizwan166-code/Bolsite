// Row Level Security check for every BolSite table, signed in as two different users (Prompt 12.3).
// Live: talks to the Supabase project in .env.local. Creates two temporary users ("bolsite-rlscheck-…"),
// their data, checks every read/write path for owner, other owner and anonymous, then deletes everything.
// Keys are read in memory only and never printed.   Run:  npm run check:rls
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).map((l) => /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]),
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !ANON || !SERVICE) {
  console.error("Supabase env vars missing in .env.local");
  process.exit(2);
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL_, SERVICE, opts);
const anon = createClient(URL_, ANON, opts);

const results = [];
const expectDenied = (name, { error, data, count }) => {
  // Denied = an error (no privilege) or nothing affected/returned (RLS filtered it out).
  const rows = Array.isArray(data) ? data.length : data ? 1 : 0;
  const ok = Boolean(error) || (rows === 0 && !count);
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (got ${rows} row(s))`}`);
};
const expectAllowed = (name, { error, data }, min = 1) => {
  const rows = Array.isArray(data) ? data.length : data ? 1 : 0;
  const ok = !error && rows >= min;
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  (${error?.message ?? `${rows} row(s)`})`}`);
};

const stamp = Date.now().toString(36);
const users = [];
async function user(tag) {
  const email = `bolsite-rlscheck-${tag}-${stamp}@example.com`;
  const password = randomBytes(18).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(error.message);
  users.push(data.user.id);
  const client = createClient(URL_, ANON, opts);
  const { error: e2 } = await client.auth.signInWithPassword({ email, password });
  if (e2) throw new Error(e2.message);
  return { id: data.user.id, client };
}

const site = { id: "rls-check", name: "RLS check", theme: { primary: "#111111", secondary: "#eeeeee", background: "#ffffff", text: "#111111", font: "inter", radius: "md" }, sections: [] };

try {
  const A = await user("a");
  const B = await user("b");
  const { data: pa } = await admin.from("projects").insert({ owner_id: A.id, name: "A site", site, published: true, slug: `rlscheck-${stamp}`, published_site: site, published_at: new Date().toISOString() }).select("id").single();
  const { data: sub } = await admin.from("submissions").insert({ project_id: pa.id, kind: "contact", data: { name: "x", message: "y", email: "x@example.com" } }).select("id").single();
  const today = new Date().toISOString().slice(0, 10);
  await admin.rpc("record_page_view", { p_project: pa.id, p_day: today, p_visitor: "a".repeat(64), p_referrer: "direct" });

  console.log("\n# profiles");
  expectAllowed("A reads own profile", await A.client.from("profiles").select("id").eq("id", A.id));
  expectDenied("B cannot read A's profile", await B.client.from("profiles").select("id").eq("id", A.id));
  expectDenied("anonymous cannot read profiles", await anon.from("profiles").select("id"));
  expectDenied("B cannot update A's profile", await B.client.from("profiles").update({ display_name: "hacked" }).eq("id", A.id).select("id"));
  expectDenied("A cannot insert a profile for someone else", await A.client.from("profiles").insert({ id: B.id, display_name: "x" }).select("id"));
  expectDenied("A cannot delete own profile directly", await A.client.from("profiles").delete().eq("id", A.id).select("id"));

  console.log("\n# projects");
  expectAllowed("A reads own project", await A.client.from("projects").select("id").eq("id", pa.id));
  expectDenied("B cannot read A's project", await B.client.from("projects").select("id").eq("id", pa.id));
  expectDenied("anonymous cannot read projects (even published)", await anon.from("projects").select("id"));
  expectDenied("A cannot insert directly (API validates first)", await A.client.from("projects").insert({ owner_id: A.id, name: "x", site }).select("id"));
  expectDenied("A cannot update the site directly (API validates first)", await A.client.from("projects").update({ site: { evil: true } }).eq("id", pa.id).select("id"));
  expectDenied("B cannot change A's notify_email", await B.client.from("projects").update({ notify_email: false }).eq("id", pa.id).select("id"));
  expectAllowed("A can change own notify_email", await A.client.from("projects").update({ notify_email: false }).eq("id", pa.id).select("id"));
  expectDenied("B cannot delete A's project", await B.client.from("projects").delete().eq("id", pa.id).select("id"));

  console.log("\n# submissions");
  expectAllowed("A reads own submissions", await A.client.from("submissions").select("id").eq("id", sub.id));
  expectDenied("B cannot read A's submissions", await B.client.from("submissions").select("id"));
  expectDenied("anonymous cannot read submissions", await anon.from("submissions").select("id"));
  expectDenied("nobody inserts directly (A)", await A.client.from("submissions").insert({ project_id: pa.id, kind: "contact", data: {} }).select("id"));
  expectDenied("nobody inserts directly (anonymous)", await anon.from("submissions").insert({ project_id: pa.id, kind: "contact", data: {} }).select("id"));
  expectDenied("B cannot change A's submission status", await B.client.from("submissions").update({ status: "spam" }).eq("id", sub.id).select("id"));
  expectDenied("A cannot rewrite a submission's data", await A.client.from("submissions").update({ data: { forged: true } }).eq("id", sub.id).select("id"));
  expectAllowed("A can change the status", await A.client.from("submissions").update({ status: "read" }).eq("id", sub.id).select("id"));
  expectDenied("B cannot delete A's submission", await B.client.from("submissions").delete().eq("id", sub.id).select("id"));

  console.log("\n# page_views / page_view_visitors");
  expectAllowed("A reads own stats", await A.client.from("page_views").select("views").eq("project_id", pa.id));
  expectDenied("B cannot read A's stats", await B.client.from("page_views").select("views"));
  expectDenied("anonymous cannot read stats", await anon.from("page_views").select("views"));
  expectDenied("A cannot edit own stats", await A.client.from("page_views").update({ views: 9999 }).eq("project_id", pa.id).select("views"));
  expectDenied("A cannot read visitor hashes", await A.client.from("page_view_visitors").select("visitor_hash"));
  expectDenied("anonymous cannot read visitor hashes", await anon.from("page_view_visitors").select("visitor_hash"));

  console.log("\n# functions");
  expectDenied("anonymous cannot call record_page_view", await anon.rpc("record_page_view", { p_project: pa.id, p_day: today, p_visitor: "b".repeat(64), p_referrer: "spam.com" }));
  expectDenied("A cannot call record_page_view", await A.client.rpc("record_page_view", { p_project: pa.id, p_day: today, p_visitor: "c".repeat(64), p_referrer: "spam.com" }));
  expectDenied("anonymous cannot call handle_new_user", await anon.rpc("handle_new_user"));
} catch (err) {
  results.push(false);
  console.log(`FAIL  check ran to the end  (${err instanceof Error ? err.message : err})`);
} finally {
  for (const id of users) await admin.auth.admin.deleteUser(id); // cascades to profiles, projects, submissions, stats
  const { data } = await admin.auth.admin.listUsers({ perPage: 200 });
  const left = (data?.users ?? []).filter((u) => u.email?.startsWith("bolsite-rlscheck-")).length;
  const { count } = await admin.from("projects").select("id", { count: "exact", head: true }).like("slug", "rlscheck-%");
  const clean = left === 0 && (count ?? 0) === 0;
  results.push(clean);
  console.log(`\n${clean ? "PASS" : "FAIL"}  cleanup (users left ${left}, projects left ${count})`);
  const failed = results.filter((r) => !r).length;
  console.log(`${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
}
