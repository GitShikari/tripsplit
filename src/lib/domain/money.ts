import type { Currency } from "@/lib/contracts";
import { MAX_AMOUNT_MINOR } from "./util";

interface CurrencyInfo {
  /** Prefix used by formatMinor (includes a trailing space for letter codes). */
  symbol: string;
  /** Lower-case prefixes/suffixes accepted by parseAmountToMinor. */
  aliases: string[];
  /** Lakh/crore grouping: 1,23,45,678. */
  indianGrouping: boolean;
}

const CURRENCY_INFO: Record<Currency, CurrencyInfo> = {
  INR: { symbol: "₹", aliases: ["₹", "rs.", "rs", "inr"], indianGrouping: true },
  USD: { symbol: "$", aliases: ["us$", "$", "usd"], indianGrouping: false },
  EUR: { symbol: "€", aliases: ["€", "eur"], indianGrouping: false },
  GBP: { symbol: "£", aliases: ["£", "gbp"], indianGrouping: false },
  AED: { symbol: "AED ", aliases: ["aed", "د.إ", "dhs", "dh"], indianGrouping: false },
  SGD: { symbol: "S$", aliases: ["s$", "sgd", "$"], indianGrouping: false },
  THB: { symbol: "฿", aliases: ["฿", "thb"], indianGrouping: false },
  JPY: { symbol: "¥", aliases: ["¥", "jpy", "円"], indianGrouping: false },
  AUD: { symbol: "A$", aliases: ["a$", "aud", "$"], indianGrouping: false },
  CAD: { symbol: "C$", aliases: ["c$", "cad", "$"], indianGrouping: false },
  NPR: { symbol: "NPR ", aliases: ["रु", "rs.", "rs", "npr"], indianGrouping: true },
  LKR: { symbol: "LKR ", aliases: ["රු", "rs.", "rs", "lkr"], indianGrouping: false },
};

/** U+2212 MINUS SIGN — typographically correct and doesn't wrap like a hyphen. */
export const MINUS_SIGN = "−";

/** Number of decimal places of the currency's minor unit (JPY → 0, everything else → 2). */
export function currencyExponent(c: Currency): number {
  return c === "JPY" ? 0 : 2;
}

export function currencySymbol(c: Currency): string {
  return CURRENCY_INFO[c].symbol.trim();
}

/** Integer-part digits, then optional ".fraction". Comma groups must look like real grouping. */
const AMOUNT_RE = /^(?:(\d{1,3}(?:,\d{2,3})*,\d{3})|(\d+))?(?:\.(\d*))?$/;

/**
 * Parses a user-typed amount into integer minor units without ever going
 * through a float. Accepts "1,200.50", "1,20,000", "1200", ".5", "5.",
 * "₹ 99.9", "Rs. 500", "99.90 INR". Returns null for empty input, negatives,
 * garbage, more fraction digits than the currency has, or values above
 * MAX_AMOUNT_MINOR. "0" parses to 0 (valid for an exact-split row); callers
 * that need a positive amount must check for that themselves.
 */
export function parseAmountToMinor(input: string, c: Currency): number | null {
  if (typeof input !== "string") return null;
  // NFKC folds full-width digits/symbols (e.g. "１２０" or "￥") to ASCII forms.
  let s = input.normalize("NFKC").trim().toLowerCase();
  if (s.length === 0 || s.length > 64) return null;

  const aliases = [...CURRENCY_INFO[c].aliases].sort((a, b) => b.length - a.length);
  for (const alias of aliases) {
    if (s.startsWith(alias)) {
      s = s.slice(alias.length).trim();
      break;
    }
    if (s.endsWith(alias)) {
      s = s.slice(0, s.length - alias.length).trim();
      break;
    }
  }

  const m = AMOUNT_RE.exec(s);
  if (!m) return null;
  const intRaw = (m[1] ?? m[2] ?? "").replace(/,/g, "");
  const fracRaw = m[3] ?? "";
  if (intRaw.length === 0 && fracRaw.length === 0) return null;

  const exp = currencyExponent(c);
  if (fracRaw.length > exp) return null;

  const intDigits = intRaw.replace(/^0+/, "");
  // 12 digits is already above the cap for every exponent; bail before Number() loses precision.
  if (intDigits.length > 12) return null;

  const intPart = intDigits.length ? Number(intDigits) : 0;
  const fracPart = exp > 0 ? Number(fracRaw.padEnd(exp, "0")) : 0;
  const minor = intPart * 10 ** exp + fracPart;
  if (!Number.isSafeInteger(minor) || minor > MAX_AMOUNT_MINOR) return null;
  return minor;
}

function groupDigits(digits: string, indian: boolean): string {
  if (digits.length <= 3) return digits;
  if (!indian) return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last3}`;
}

function toSafeMinor(minor: number): number {
  if (!Number.isFinite(minor)) return 0;
  const r = Math.round(minor);
  return r === 0 ? 0 : r; // normalises -0
}

function compactBody(abs: number, c: Currency, info: CurrencyInfo): string {
  const scale = 10 ** currencyExponent(c);
  const units: [number, string][] = info.indianGrouping
    ? [
        [1e7, "Cr"],
        [1e5, "L"],
        [1e3, "K"],
      ]
    : [
        [1e9, "B"],
        [1e6, "M"],
        [1e3, "K"],
      ];
  for (const [unit, suffix] of units) {
    const tenths = Math.round((abs * 10) / (unit * scale));
    // Round up into a bigger unit (99,999.99 → "1L"), but never turn 950 into "1K".
    const reaches = abs >= unit * scale || (unit !== 1e3 && tenths >= 10);
    if (reaches) {
      const whole = Math.floor(tenths / 10);
      const dec = tenths % 10;
      return `${groupDigits(String(whole), info.indianGrouping)}${dec ? `.${dec}` : ""}${suffix}`;
    }
  }
  return plainBody(abs, c, info, true);
}

function plainBody(abs: number, c: Currency, info: CurrencyInfo, dropZeroFraction: boolean): string {
  const exp = currencyExponent(c);
  const scale = 10 ** exp;
  const major = Math.floor(abs / scale);
  const frac = abs - major * scale;
  const grouped = groupDigits(String(major), info.indianGrouping);
  if (exp === 0 || (dropZeroFraction && frac === 0)) return grouped;
  return `${grouped}.${String(frac).padStart(exp, "0")}`;
}

/**
 * Formats integer minor units for display: "₹1,23,456.50", "$1,234.50", "¥1,200".
 * Negative values always get a real minus sign (U+2212) before the symbol;
 * `sign: true` additionally prefixes "+" on positive values (zero gets no sign).
 * `compact: true` abbreviates large values ("₹1.2L", "₹3.4Cr", "$12.5K", "$1.2M")
 * and drops a zero fraction on small ones ("₹950").
 */
export function formatMinor(minor: number, c: Currency, opts: { sign?: boolean; compact?: boolean } = {}): string {
  const info = CURRENCY_INFO[c];
  const value = toSafeMinor(minor);
  const abs = Math.abs(value);
  const body = opts.compact ? compactBody(abs, c, info) : plainBody(abs, c, info, false);
  const prefix = value < 0 ? MINUS_SIGN : opts.sign && value > 0 ? "+" : "";
  return `${prefix}${info.symbol}${body}`;
}

/**
 * Minor units → a plain string suitable for an <input> and for
 * parseAmountToMinor: 120050 → "1200.50", 120000 → "1200", JPY 1200 → "1200".
 * Negative values use an ASCII "-" (never produced for amounts, but defined).
 */
export function minorToInputString(minor: number, c: Currency): string {
  const value = toSafeMinor(minor);
  const exp = currencyExponent(c);
  const scale = 10 ** exp;
  const abs = Math.abs(value);
  const major = Math.floor(abs / scale);
  const frac = abs - major * scale;
  const body = exp === 0 || frac === 0 ? String(major) : `${major}.${String(frac).padStart(exp, "0")}`;
  return value < 0 ? `-${body}` : body;
}
