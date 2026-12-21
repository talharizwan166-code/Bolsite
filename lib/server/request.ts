import "server-only";
import type { z } from "zod";

export const fail = (status: number, error: string, extra: Record<string, unknown> = {}) => Response.json({ error, ...extra }, { status });

/** Read a JSON body with a size cap and validate it with Zod. Returns the data, or a ready error Response. */
export async function readJson<T extends z.ZodType>(request: Request, schema: T, maxBytes: number): Promise<{ data: z.infer<T> } | { response: Response }> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > maxBytes) return { response: fail(413, "Request is too large") };
  const raw = await request.text();
  if (raw.length > maxBytes) return { response: fail(413, "Request is too large") };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { response: fail(400, "Body must be JSON") };
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "body"}: ${i.message}`);
    return { response: fail(400, `Invalid request: ${issues.join("; ")}`) };
  }
  return { data: parsed.data };
}
