import { describe, expect, it } from "vitest";
import { estimateLeg, formatDistance, formatDuration, haversineKm, routeTotals } from "@/lib/geo";

const delhi = { lat: 28.6139, lng: 77.209 };
const mumbai = { lat: 19.076, lng: 72.8777 };
const jaipur = { lat: 26.9124, lng: 75.7873 };

describe("geo", () => {
  it("haversine matches known distances", () => {
    expect(haversineKm(delhi, mumbai)).toBeGreaterThan(1130);
    expect(haversineKm(delhi, mumbai)).toBeLessThan(1160);
    expect(haversineKm(delhi, delhi)).toBe(0);
  });

  it("estimates legs per mode and returns null without coordinates", () => {
    const car = estimateLeg(delhi, jaipur, "car");
    const flight = estimateLeg(delhi, mumbai, "flight");
    expect(car?.distanceKm).toBeCloseTo(haversineKm(delhi, jaipur) * 1.3, 5);
    expect(flight?.durationMinutes).toBeGreaterThan(120);
    expect(estimateLeg(delhi, jaipur, "walk")?.durationMinutes).toBeGreaterThan(car?.durationMinutes ?? 0);
    expect(estimateLeg({ lat: null, lng: null }, jaipur, "car")).toBeNull();
    expect(estimateLeg(delhi, { lat: 1, lng: null }, "car")).toBeNull();
  });

  it("formats distance and duration", () => {
    expect(formatDistance(0.85)).toBe("850 m");
    expect(formatDistance(12.2)).toBe("12 km");
    expect(formatDuration(45)).toBe("45 min");
    expect(formatDuration(200)).toBe("3 h 20 min");
    expect(formatDuration(120)).toBe("2 h");
    expect(formatDuration(1680)).toBe("1 d 4 h");
  });

  it("sums only estimable legs", () => {
    const t = routeTotals([
      { ...delhi, modeToNext: "car" },
      { ...jaipur, modeToNext: "car" },
      { lat: null, lng: null, modeToNext: "car" },
      { ...mumbai, modeToNext: "car" },
    ]);
    expect(t.legs).toBe(1);
    expect(t.distanceKm).toBeCloseTo(haversineKm(delhi, jaipur) * 1.3, 5);
    expect(routeTotals([]).legs).toBe(0);
  });
});
