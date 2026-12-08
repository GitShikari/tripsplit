import { describe, expect, it } from "vitest";
import { TOUR_STEPS } from "./steps";
import { clampStep, overlapsY, placeCard, scrollTargetY, spotlightRect, tripHref, tripSubPath } from "./tour-logic";

const viewport = { width: 1280, height: 800 };
const card = { width: 352, height: 200 };

describe("tour steps", () => {
  it("have unique ids, start and end centred on the overview", () => {
    const ids = TOUR_STEPS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(TOUR_STEPS[0]).toMatchObject({ path: "" });
    expect(TOUR_STEPS[0].target).toBeUndefined();
    expect(TOUR_STEPS[TOUR_STEPS.length - 1].target).toBeUndefined();
  });

  it("target data-tour anchors", () => {
    for (const s of TOUR_STEPS) if (s.target) expect(s.target).toMatch(/^\[data-tour="[a-z-]+"\]$/);
  });
});

describe("paths", () => {
  it("extracts the sub-path within a trip", () => {
    expect(tripSubPath("/trips/abc", "abc")).toBe("");
    expect(tripSubPath("/trips/abc/", "abc")).toBe("");
    expect(tripSubPath("/trips/abc/expenses", "abc")).toBe("/expenses");
    expect(tripSubPath("/trips/abcd/expenses", "abc")).toBeNull();
    expect(tripSubPath("/trips", "abc")).toBeNull();
  });

  it("builds hrefs", () => {
    expect(tripHref("a b", "/route")).toBe("/trips/a%20b/route");
    expect(tripSubPath(tripHref("a b", "/route"), "a b")).toBe("/route");
  });

  it("clamps step indexes", () => {
    expect(clampStep(-1, 5)).toBe(0);
    expect(clampStep(7, 5)).toBe(4);
    expect(clampStep(2, 5)).toBe(2);
    expect(clampStep(3, 0)).toBe(0);
  });
});

describe("spotlightRect", () => {
  it("pads the target", () => {
    expect(spotlightRect({ top: 100, left: 100, width: 50, height: 20 }, viewport)).toEqual({
      top: 92,
      left: 92,
      width: 66,
      height: 36,
    });
  });

  it("keeps a tall target inside the viewport", () => {
    const r = spotlightRect({ top: -500, left: 0, width: 2000, height: 3000 }, viewport);
    expect(r).toEqual({ top: 4, left: 4, width: 1272, height: 792 });
  });
});

describe("placeCard", () => {
  it("uses the preferred side when it fits", () => {
    const pos = placeCard({ top: 100, left: 400, width: 200, height: 50 }, card, viewport, "bottom");
    expect(pos.placement).toBe("bottom");
    expect(pos.top).toBe(162);
    expect(pos.left).toBe(400 + 100 - 176);
  });

  it("flips to the opposite side when the preferred one doesn't fit", () => {
    const pos = placeCard({ top: 650, left: 400, width: 200, height: 50 }, card, viewport, "bottom");
    expect(pos.placement).toBe("top");
    expect(pos.top).toBe(650 - 12 - 200);
  });

  it("clamps horizontally near the edge", () => {
    const pos = placeCard({ top: 100, left: 1250, width: 20, height: 20 }, card, viewport, "bottom");
    expect(pos.left).toBe(1280 - 352 - 12);
  });

  it("falls back to overlapping the bottom when nothing fits", () => {
    const pos = placeCard({ top: 4, left: 4, width: 1272, height: 792 }, card, viewport, "right");
    expect(pos.placement).toBe("center");
    expect(pos.top).toBe(800 - 200 - 12);
  });
});

describe("scrollTargetY", () => {
  it("leaves visible targets alone", () => {
    expect(scrollTargetY({ top: 200, left: 0, width: 10, height: 100 }, 0, 800, 128, 24)).toBeNull();
  });

  it("centres a target below the fold within the band", () => {
    // band 128..776 (648 tall); a 100px target centres at 128 + 274 = 402
    expect(scrollTargetY({ top: 1000, left: 0, width: 10, height: 100 }, 50, 800, 128, 24)).toBe(50 + 1000 - 402);
  });

  it("aligns tall targets to the top of the band", () => {
    expect(scrollTargetY({ top: 900, left: 0, width: 10, height: 2000 }, 0, 800, 128, 24)).toBe(900 - 128);
  });

  it("never scrolls above the page", () => {
    expect(scrollTargetY({ top: -10, left: 0, width: 10, height: 20 }, 0, 800, 128, 24)).toBe(0);
  });
});

describe("overlapsY", () => {
  it("detects vertical overlap", () => {
    expect(overlapsY({ top: 0, bottom: 10 }, { top: 5, bottom: 20 })).toBe(true);
    expect(overlapsY({ top: 0, bottom: 10 }, { top: 10, bottom: 20 })).toBe(false);
  });
});
