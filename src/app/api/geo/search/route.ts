import { z } from "zod";
import type { GeoResult, GeoSearchResponse } from "@/lib/contracts";
import { requireUser } from "@/server/auth";
import { cacheGet, cacheSet, normalizeCacheKey } from "@/server/cache";
import { handler } from "@/server/http";
import { rateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TTL_SEC = 30 * 24 * 3600;
const EMPTY: GeoSearchResponse = { results: [] };

const nominatimSchema = z.array(
  z.object({
    name: z.string().optional(),
    display_name: z.string(),
    lat: z.coerce.number().min(-90).max(90),
    lon: z.coerce.number().min(-180).max(180),
  }),
);

async function searchNominatim(q: string): Promise<GeoResult[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "6");
  url.searchParams.set("addressdetails", "0");
  url.searchParams.set("q", q);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "TripSplit/1.0 (hackathon project)", "Accept-Language": "en" },
      signal: ctrl.signal,
    });
    if (!res.ok) return [];
    const parsed = nominatimSchema.safeParse(await res.json());
    if (!parsed.success) return [];
    return parsed.data.map((r) => ({
      name: (r.name?.trim() || r.display_name.split(",")[0]?.trim() || r.display_name).slice(0, 120),
      displayName: r.display_name.slice(0, 300),
      lat: r.lat,
      lng: r.lon,
    }));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export const GET = handler(async (req): Promise<GeoSearchResponse> => {
  const user = await requireUser(req);
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2 || q.length > 100) return EMPTY;

  const key = normalizeCacheKey(q);
  const cached = await cacheGet<GeoResult[]>("geo", key);
  if (cached) return { results: cached };

  try {
    await rateLimit(`geo:${user._id.toHexString()}`, 30, 60);
  } catch {
    return EMPTY;
  }
  const results = await searchNominatim(q);
  // Empty results may be a transient upstream failure, so they are not cached.
  if (results.length > 0) await cacheSet("geo", key, results, TTL_SEC);
  return { results };
});
