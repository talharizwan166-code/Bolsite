/**
 * A tiny in-memory stand-in for the parts of supabase-js' query builder BolSite uses:
 * from().select/insert/update/delete + eq/order/single/maybeSingle, { count, head }.
 * `as(ownerId)` returns a client that behaves like a user session under RLS (only rows with owner_id = ownerId);
 * `admin` is the service role (sees everything). Timestamps compare by instant, like Postgres timestamptz.
 */

type Row = Record<string, unknown>;
type Filter = [col: string, value: unknown];
type Result = { data: unknown; error: { message: string } | null; count?: number | null };

const sameValue = (col: string, a: unknown, b: unknown) =>
  col.endsWith("_at") && typeof a === "string" && typeof b === "string" ? Date.parse(a) === Date.parse(b) : a === b;

export function createFakeDb(tables: Record<string, Row[]> = {}) {
  const data: Record<string, Row[]> = tables;
  let failNext: string | null = null;

  function client(rlsOwner: string | null) {
    return {
      from(table: string) {
        const state = {
          action: "select" as "select" | "insert" | "update" | "delete",
          filters: [] as Filter[],
          ranges: [] as Filter[], // gte

          payload: null as Row | null,
          order: null as { col: string; asc: boolean } | null,
          single: false,
          limitTo: null as number | null,
          maybe: false,
          head: false,
          count: false,
        };
        const run = (): Result => {
          if (failNext) {
            const message = failNext;
            failNext = null;
            return { data: null, error: { message } };
          }
          const rows = (data[table] ??= []);
          const atLeast = (c: string, a: unknown, b: unknown) =>
            c.endsWith("_at") ? Date.parse(String(a)) >= Date.parse(String(b)) : (a as number) >= (b as number);
          const visible = (r: Row) =>
            (rlsOwner === null || r.owner_id === rlsOwner) &&
            state.filters.every(([c, v]) => sameValue(c, r[c], v)) &&
            state.ranges.every(([c, v]) => atLeast(c, r[c], v));
          let out: Row[];
          if (state.action === "insert") {
            const row: Row = { id: crypto.randomUUID(), ...state.payload };
            if (rlsOwner !== null && row.owner_id !== rlsOwner) return { data: null, error: { message: "new row violates row-level security policy" } };
            rows.push(row);
            out = [row];
          } else if (state.action === "update") {
            out = rows.filter(visible);
            // Unique columns (like projects.slug): a clash is Postgres error 23505.
            const slug = state.payload?.slug;
            if (slug != null && rows.some((r) => r.slug === slug && !out.includes(r))) {
              return { data: null, error: { message: "duplicate key value violates unique constraint", code: "23505" } as never };
            }
            for (const r of out) Object.assign(r, state.payload);
          } else if (state.action === "delete") {
            out = rows.filter(visible);
            data[table] = rows.filter((r) => !out.includes(r));
          } else {
            out = rows.filter(visible);
          }
          if (state.order) {
            const { col, asc } = state.order;
            out = [...out].sort((a, b) => (String(a[col]) < String(b[col]) ? -1 : 1) * (asc ? 1 : -1));
          }
          if (state.limitTo !== null) out = out.slice(0, state.limitTo);
          const copies = out.map((r) => structuredClone(r));
          if (state.head) return { data: null, error: null, count: copies.length };
          if (state.single) return copies.length === 1 ? { data: copies[0], error: null } : { data: null, error: { message: "JSON object requested, multiple (or no) rows returned" } };
          if (state.maybe) return { data: copies[0] ?? null, error: null };
          return { data: copies, error: null, count: state.count ? copies.length : null };
        };
        const builder = {
          select(_cols?: string, opts?: { count?: string; head?: boolean }) {
            if (opts?.head) state.head = true;
            if (opts?.count) state.count = true;
            return builder;
          },
          insert(row: Row) {
            state.action = "insert";
            state.payload = row;
            return builder;
          },
          update(patch: Row) {
            state.action = "update";
            state.payload = patch;
            return builder;
          },
          delete() {
            state.action = "delete";
            return builder;
          },
          eq(col: string, value: unknown) {
            state.filters.push([col, value]);
            return builder;
          },
          gte(col: string, value: unknown) {
            state.ranges.push([col, value]);
            return builder;
          },
          order(col: string, opts?: { ascending?: boolean }) {
            state.order = { col, asc: opts?.ascending ?? true };
            return builder;
          },
          limit(n: number) {
            state.limitTo = n;
            return builder;
          },
          single() {
            state.single = true;
            return builder;
          },
          maybeSingle() {
            state.maybe = true;
            return builder;
          },
          then<A, B>(resolve: (r: Result) => A, reject?: (e: unknown) => B) {
            return Promise.resolve().then(run).then(resolve, reject);
          },
        };
        return builder;
      },
    };
  }

  return {
    data,
    admin: client(null),
    as: (ownerId: string) => client(ownerId),
    /** The next query returns this error (simulates a network / database failure). */
    failNextWith(message: string) {
      failNext = message;
    },
  };
}

export type FakeClient = ReturnType<ReturnType<typeof createFakeDb>["as"]>;
