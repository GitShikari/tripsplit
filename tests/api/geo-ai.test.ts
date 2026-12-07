import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GeoSearchResponse, SuggestionsResponse } from "@/lib/contracts";
import { Client, createTrip, newUser } from "../helpers/client";

const uniq = () => randomBytes(4).toString("hex");

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("geo search", () => {
  it("requires login", async () => {
    vi.stubGlobal("fetch", vi.fn());
    expect((await new Client().get("/api/geo/search?q=Jaipur")).status).toBe(401);
  });

  it("returns mapped results and caches them", async () => {
    const q = `Jaipur${uniq()}`;
    const fetchMock = vi.fn(async () =>
      jsonResponse([{ name: "Jaipur", display_name: "Jaipur, Rajasthan, India", lat: "26.9", lon: "75.8" }]),
    );
    vi.stubGlobal("fetch", fetchMock);
    const u = await newUser();
    const a = await u.get<GeoSearchResponse>(`/api/geo/search?q=${q}`);
    expect(a.data.results).toEqual([{ name: "Jaipur", displayName: "Jaipur, Rajasthan, India", lat: 26.9, lng: 75.8 }]);
    const b = await u.get<GeoSearchResponse>(`/api/geo/search?q=${encodeURIComponent(` ${q.toUpperCase()} `)}`);
    expect(b.data.results).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = (fetchMock.mock.calls[0] as unknown as [URL, RequestInit])[1];
    expect((init.headers as Record<string, string>)["User-Agent"]).toMatch(/^TripSplit/);
  });

  it("fails soft on upstream errors and short queries", async () => {
    const u = await newUser();
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 503)));
    const a = await u.get<GeoSearchResponse>(`/api/geo/search?q=Nowhere${uniq()}`);
    expect(a.status).toBe(200);
    expect(a.data.results).toEqual([]);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("boom"); }));
    expect((await u.get<GeoSearchResponse>(`/api/geo/search?q=Other${uniq()}`)).data.results).toEqual([]);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await u.get<GeoSearchResponse>("/api/geo/search?q=a")).data.results).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

const guide = {
  summary: "A pink city.",
  placesToVisit: [{ name: "Amber Fort", description: "Hilltop fort." }],
  localFood: [{ name: "Dal baati", description: "Hearty." }],
  tips: ["Go early."],
};

async function setup() {
  const u = await newUser();
  const place = `Jaipur${uniq()}`;
  const d = await createTrip(u, { origin: place, destination: "Udaipur" });
  const stopId = d.trip.stops[0]?.id ?? "";
  return { u, d, place, url: `/api/trips/${d.trip.id}/stops/${stopId}/suggestions` };
}

const geminiBody = (text: string) => ({ candidates: [{ content: { parts: [{ text }] } }] });

describe("stop suggestions", () => {
  it("is unavailable without an API key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { u, url } = await setup();
    const res = await u.post<SuggestionsResponse>(url);
    expect(res.status).toBe(200);
    expect(res.data.suggestions.source).toBe("unavailable");
    expect(res.data.suggestions.reason).toBe("AI suggestions are not configured.");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns validated AI output, then the cache", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const fetchMock = vi.fn(async () => jsonResponse(geminiBody(JSON.stringify({ ...guide, extra: "x" }))));
    vi.stubGlobal("fetch", fetchMock);
    const { u, url, place } = await setup();
    const a = await u.post<SuggestionsResponse>(url);
    expect(a.data.suggestions.source).toBe("ai");
    expect(a.data.suggestions.place).toBe(place);
    expect(a.data.suggestions.placesToVisit[0]?.name).toBe("Amber Fort");
    expect(a.data.suggestions).not.toHaveProperty("extra");
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).not.toContain("test-key");
    expect((call[1].headers as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
    const b = await u.post<SuggestionsResponse>(url);
    expect(b.data.suggestions.source).toBe("cache");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is unavailable on malformed output or quota errors", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const { u, url } = await setup();
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(geminiBody("not json"))));
    expect((await u.post<SuggestionsResponse>(url)).data.suggestions.source).toBe("unavailable");
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse(geminiBody(JSON.stringify({ summary: "x" })))));
    expect((await u.post<SuggestionsResponse>(url)).data.suggestions.source).toBe("unavailable");
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({}, 429)));
    const r = await u.post<SuggestionsResponse>(url);
    expect(r.status).toBe(200);
    expect(r.data.suggestions.source).toBe("unavailable");
  });

  it("hides the trip from non-members and unknown stops", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn());
    const { u, url, d } = await setup();
    const outsider = await newUser("Outsider");
    expect((await outsider.post(url)).status).toBe(404);
    expect((await u.post(`/api/trips/${d.trip.id}/stops/nope/suggestions`)).status).toBe(404);
  });
});
