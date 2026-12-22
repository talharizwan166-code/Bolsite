// Proves no secret reaches the browser (Prompt 12.3). Run after `npm run build`:  npm run check:secrets
// Scans everything a browser can download (.next/static) and every prerendered page (.next/server/app/*.html,
// *.rsc, *.body) for: the actual secret values from .env.local (compared in memory, never printed), the secret
// variable names, and well-known key prefixes. Prints only file counts and which variable matched.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const env = existsSync(path.join(root, ".env.local"))
  ? Object.fromEntries(
      readFileSync(path.join(root, ".env.local"), "utf8").split(/\r?\n/).map((l) => /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]),
    )
  : {};

// Server-only secrets (NEXT_PUBLIC_* values are public by design and are not checked here).
const SECRET_NAMES = ["SUPABASE_SERVICE_ROLE_KEY", "GROQ_API_KEY", "RESEND_API_KEY", "IP_HASH_SALT"];
const values = SECRET_NAMES.map((name) => [name, env[name]]).filter(([, v]) => v && v.length >= 12);
const PATTERNS = [
  ["Groq key prefix gsk_", /gsk_[A-Za-z0-9]{20,}/],
  ["Resend key prefix re_", /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}/],
  ["Supabase secret key prefix sb_secret_", /sb_secret_[A-Za-z0-9_-]{10,}/],
  // A Supabase service-role JWT has "role":"service_role" in its (base64) payload.
  ["service_role JWT", /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*(?:c2VydmljZV9yb2xl|InNlcnZpY2Vfcm9sZS)[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+/],
  ...SECRET_NAMES.map((n) => [`variable name ${n}`, new RegExp(`\\b${n}\\b`)]),
];

function* walk(dir, filter) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p, filter);
    else if (filter(p)) yield p;
  }
}

const targets = [
  ...walk(path.join(root, ".next", "static"), () => true),
  ...walk(path.join(root, ".next", "server", "app"), (p) => /\.(html|rsc|body|meta)$/.test(p)),
];
if (targets.length === 0) {
  console.error("No build output found: run `npm run build` first.");
  process.exit(2);
}

const hits = new Map();
for (const file of targets) {
  const text = readFileSync(file, "latin1");
  for (const [name, value] of values) if (text.includes(value)) hits.set(`value of ${name}`, (hits.get(`value of ${name}`) ?? 0) + 1);
  for (const [label, re] of PATTERNS) if (re.test(text)) hits.set(label, (hits.get(label) ?? 0) + 1);
}

console.log(`Scanned ${targets.length} browser-reachable files; checked the values of ${values.map(([n]) => n).join(", ") || "no secrets (none set)"}.`);
if (hits.size === 0) {
  console.log("PASS  no secret values, secret variable names or key prefixes found.");
  process.exit(0);
}
for (const [label, n] of hits) console.log(`FAIL  ${label}: found in ${n} file(s)`);
process.exit(1);
