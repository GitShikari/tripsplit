import type { TravelMode } from "@/lib/contracts";

export interface LatLng {
  lat: number;
  lng: number;
}
export interface GeoStop {
  lat: number | null;
  lng: number | null;
  modeToNext: TravelMode;
}
export interface LegEstimate {
  distanceKm: number;
  durationMinutes: number;
}

const EARTH_RADIUS_KM = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in km. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Straight-line distance is multiplied by `detour` to approximate the real path;
 * `overheadMinutes` covers fixed time such as airport check-in. Rough by design.
 */
export const MODE_ESTIMATES: Record<TravelMode, { detour: number; speedKmh: number; overheadMinutes: number }> = {
  car: { detour: 1.3, speedKmh: 55, overheadMinutes: 0 },
  bus: { detour: 1.3, speedKmh: 40, overheadMinutes: 0 },
  train: { detour: 1.2, speedKmh: 60, overheadMinutes: 0 },
  flight: { detour: 1.0, speedKmh: 700, overheadMinutes: 120 },
  bike: { detour: 1.3, speedKmh: 35, overheadMinutes: 0 },
  walk: { detour: 1.2, speedKmh: 5, overheadMinutes: 0 },
  ferry: { detour: 1.1, speedKmh: 25, overheadMinutes: 0 },
  other: { detour: 1.3, speedKmh: 55, overheadMinutes: 0 },
};

const hasCoords = (s: { lat: number | null; lng: number | null }): s is LatLng =>
  typeof s.lat === "number" && typeof s.lng === "number" && Number.isFinite(s.lat) && Number.isFinite(s.lng);

export function estimateLeg(
  from: { lat: number | null; lng: number | null },
  to: { lat: number | null; lng: number | null },
  mode: TravelMode,
): LegEstimate | null {
  if (!hasCoords(from) || !hasCoords(to)) return null;
  const m = MODE_ESTIMATES[mode];
  const distanceKm = haversineKm(from, to) * m.detour;
  const durationMinutes = Math.round((distanceKm / m.speedKmh) * 60 + m.overheadMinutes);
  return { distanceKm, durationMinutes };
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${Math.round(km)} km`;
}

export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return `${total} min`;
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const mins = total % 60;
  if (days > 0) return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
  return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
}

/** Sums estimable legs; `legs` is how many of the stops' legs had coordinates. */
export function routeTotals(stops: GeoStop[]): { distanceKm: number; durationMinutes: number; legs: number } {
  let distanceKm = 0;
  let durationMinutes = 0;
  let legs = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (!a || !b) continue;
    const est = estimateLeg(a, b, a.modeToNext);
    if (!est) continue;
    distanceKm += est.distanceKm;
    durationMinutes += est.durationMinutes;
    legs++;
  }
  return { distanceKm, durationMinutes, legs };
}
