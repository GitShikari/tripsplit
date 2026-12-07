import type { Currency } from "@/lib/contracts";
import { currencyExponent } from "@/lib/domain";

/** UPI wants a plain decimal with exactly 2 places: 290000 → "2900.00". */
export function upiAmount(minor: number, currency: Currency = "INR"): string {
  const exp = currencyExponent(currency);
  const scale = 10 ** exp;
  const abs = Math.max(0, Math.round(minor));
  const major = Math.floor(abs / scale);
  const frac = abs - major * scale;
  const frac2 = exp === 0 ? "00" : String(frac).padStart(exp, "0").slice(0, 2).padEnd(2, "0");
  return `${major}.${frac2}`;
}

/**
 * `upi://pay` deep link (NPCI linking spec). Every value is URL-encoded; the
 * payee name and note are user data and may contain spaces, `&` or emoji.
 */
export function buildUpiLink(input: { upiId: string; name: string; amountMinor: number; note: string }): string {
  const params: [string, string][] = [
    ["pa", input.upiId.trim()],
    ["pn", input.name],
    ["am", upiAmount(input.amountMinor, "INR")],
    ["cu", "INR"],
    ["tn", input.note.slice(0, 80)],
  ];
  return `upi://pay?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
}
