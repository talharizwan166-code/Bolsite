import "server-only";

/**
 * A tiny in-memory fixed-window limiter for cheap public reads (booking slots, page-view beacons).
 * Per server instance only: on Vercel each warm function has its own memory, so this is a speed bump against
 * one noisy client, not a hard global limit. Writes that matter (submissions) count rows in the database instead.
 */
export function createLimiter({ limit, windowMs, maxKeys = 5000 }: { limit: number; windowMs: number; maxKeys?: number }) {
  const hits = new Map<string, { count: number; reset: number }>();
  return function allow(key: string, now = Date.now()): boolean {
    const entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      if (hits.size >= maxKeys) {
        for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
        if (hits.size >= maxKeys) hits.delete(hits.keys().next().value!);
      }
      hits.set(key, { count: 1, reset: now + windowMs });
      return true;
    }
    entry.count++;
    return entry.count <= limit;
  };
}
