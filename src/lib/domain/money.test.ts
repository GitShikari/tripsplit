import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { CURRENCIES } from "@/lib/contracts";
import type { Currency } from "@/lib/contracts";
import {
  MAX_AMOUNT_MINOR,
  MINUS_SIGN,
  currencyExponent,
  currencySymbol,
  formatMinor,
  minorToInputString,
  parseAmountToMinor,
} from "./index";

describe("currencyExponent", () => {
  it("is 0 for JPY and 2 for every other currency", () => {
    for (const c of CURRENCIES) expect(currencyExponent(c)).toBe(c === "JPY" ? 0 : 2);
  });
});

describe("parseAmountToMinor", () => {
  const ok: [string, Currency, number][] = [
    ["1,200.50", "INR", 120050],
    ["1200", "INR", 120000],
    ["1200.5", "INR", 120050],
    [".5", "INR", 50],
    ["0.05", "INR", 5],
    ["0.01", "USD", 1],
    ["5.", "INR", 500],
    ["₹ 99.9", "INR", 9990],
    ["₹99.90", "INR", 9990],
    ["Rs. 500", "INR", 50000],
    ["rs 500", "INR", 50000],
    ["INR 1,000", "INR", 100000],
    ["1,000 INR", "INR", 100000],
    ["  42  ", "INR", 4200],
    ["1,20,000", "INR", 12000000],
    ["1,23,45,678.90", "INR", 1234567890],
    ["1,234,567.89", "USD", 123456789],
    ["$12.34", "USD", 1234],
    ["€7", "EUR", 700],
    ["£0.99", "GBP", 99],
    ["S$5", "SGD", 500],
    ["¥1,200", "JPY", 1200],
    ["1200", "JPY", 1200],
    ["￥１２００", "JPY", 1200], // full-width input folds via NFKC
    ["0", "INR", 0],
    ["0.00", "INR", 0],
    ["007.10", "INR", 710],
    ["1000000000", "INR", MAX_AMOUNT_MINOR], // ₹1,00,00,00,000.00 is exactly the cap
    ["100000000000", "JPY", MAX_AMOUNT_MINOR],
    // 0.1 + 0.2 style float traps must be exact
    ["0.29", "INR", 29],
    ["1.15", "INR", 115],
    ["4.35", "INR", 435],
  ];
  it.each(ok)("parses %j (%s) → %d", (input, c, expected) => {
    expect(parseAmountToMinor(input, c)).toBe(expected);
  });

  const bad: [string, Currency][] = [
    ["", "INR"],
    ["   ", "INR"],
    [".", "INR"],
    ["-5", "INR"],
    ["−5", "INR"],
    ["- 5", "INR"],
    ["₹-5", "INR"],
    ["+5", "INR"],
    ["abc", "INR"],
    ["12abc", "INR"],
    ["1.2.3", "INR"],
    ["1,2", "INR"],
    ["12,34", "INR"], // European decimal comma is ambiguous → reject rather than guess
    ["1,,200", "INR"],
    [",200", "INR"],
    ["1200,", "INR"],
    ["1,2000", "INR"],
    ["1 200", "INR"],
    ["1.234", "INR"], // more decimals than INR has
    ["0.001", "USD"],
    ["1.5", "JPY"], // JPY has no minor unit
    ["1200.50", "JPY"],
    ["1e5", "INR"],
    ["Infinity", "INR"],
    ["NaN", "INR"],
    ["0x10", "INR"],
    ["1000000000.01", "INR"], // one paisa above the cap
    ["100000000001", "JPY"],
    ["99999999999999999999", "INR"],
    ["$5", "INR"], // another currency's symbol
    ["₹ ₹ 5", "INR"],
    ["5 ₹ INR", "INR"],
  ];
  it.each(bad)("rejects %j (%s)", (input, c) => {
    expect(parseAmountToMinor(input, c)).toBeNull();
  });

  it("returns null for non-string input instead of throwing", () => {
    expect(parseAmountToMinor(undefined as unknown as string, "INR")).toBeNull();
    expect(parseAmountToMinor(12 as unknown as string, "INR")).toBeNull();
  });
});

describe("formatMinor", () => {
  const cases: [number, Currency, { sign?: boolean; compact?: boolean } | undefined, string][] = [
    [120050, "INR", undefined, "₹1,200.50"],
    [0, "INR", undefined, "₹0.00"],
    [1, "INR", undefined, "₹0.01"],
    [99, "INR", undefined, "₹0.99"],
    [12345678, "INR", undefined, "₹1,23,456.78"],
    [1234567890, "INR", undefined, "₹1,23,45,678.90"],
    [100000, "INR", undefined, "₹1,000.00"],
    [10000000, "INR", undefined, "₹1,00,000.00"],
    [12345678, "USD", undefined, "$123,456.78"],
    [123456789, "USD", undefined, "$1,234,567.89"],
    [1200, "JPY", undefined, "¥1,200"],
    [5, "JPY", undefined, "¥5"],
    [500, "EUR", undefined, "€5.00"],
    [500, "GBP", undefined, "£5.00"],
    [500, "AED", undefined, "AED 5.00"],
    [500, "THB", undefined, "฿5.00"],
    [123456789, "NPR", undefined, "NPR 12,34,567.89"],
    [123456789, "LKR", undefined, "LKR 1,234,567.89"],
    [-120050, "INR", undefined, `${MINUS_SIGN}₹1,200.50`],
    [-120050, "INR", { sign: true }, `${MINUS_SIGN}₹1,200.50`],
    [120050, "INR", { sign: true }, "+₹1,200.50"],
    [0, "INR", { sign: true }, "₹0.00"],
    [-0, "INR", { sign: true }, "₹0.00"],
    [95000, "INR", { compact: true }, "₹950"],
    [95050, "INR", { compact: true }, "₹950.50"],
    [1250000, "INR", { compact: true }, "₹12.5K"],
    [12000000, "INR", { compact: true }, "₹1.2L"],
    [9999999, "INR", { compact: true }, "₹1L"],
    [340000000, "INR", { compact: true }, "₹34L"],
    [3400000000, "INR", { compact: true }, "₹3.4Cr"],
    [1250000, "USD", { compact: true }, "$12.5K"],
    [120000000, "USD", { compact: true }, "$1.2M"],
    [-120000000, "USD", { compact: true, sign: true }, `${MINUS_SIGN}$1.2M`],
    [1500, "JPY", { compact: true }, "¥1.5K"],
  ];
  it.each(cases)("formats %d %s %j → %s", (minor, c, opts, expected) => {
    expect(formatMinor(minor, c, opts)).toBe(expected);
  });

  it("never emits a hyphen-minus for negatives", () => {
    fc.assert(
      fc.property(fc.integer({ min: -MAX_AMOUNT_MINOR, max: -1 }), fc.constantFrom(...CURRENCIES), (m, c) => {
        const s = formatMinor(m, c);
        expect(s.startsWith(MINUS_SIGN)).toBe(true);
        expect(s.includes("-")).toBe(false);
      }),
    );
  });

  it("exposes the display symbol", () => {
    expect(currencySymbol("INR")).toBe("₹");
    expect(currencySymbol("AED")).toBe("AED");
  });
});

describe("minorToInputString", () => {
  it.each([
    [120050, "INR", "1200.50"],
    [120000, "INR", "1200"],
    [5, "INR", "0.05"],
    [50, "INR", "0.50"],
    [0, "INR", "0"],
    [1200, "JPY", "1200"],
    [-120050, "INR", "-1200.50"],
  ] as [number, Currency, string][])("%d %s → %s", (m, c, s) => {
    expect(minorToInputString(m, c)).toBe(s);
  });
});

describe("parse/format round trips", () => {
  const amount = fc.integer({ min: 0, max: MAX_AMOUNT_MINOR });
  const currency = fc.constantFrom(...CURRENCIES);

  it("parse(minorToInputString(x)) === x", () => {
    fc.assert(
      fc.property(amount, currency, (m, c) => {
        expect(parseAmountToMinor(minorToInputString(m, c), c)).toBe(m);
      }),
      { numRuns: 2000 },
    );
  });

  it("parse(formatMinor(x)) === x (grouping and symbol are accepted back)", () => {
    fc.assert(
      fc.property(amount, currency, (m, c) => {
        expect(parseAmountToMinor(formatMinor(m, c), c)).toBe(m);
      }),
      { numRuns: 2000 },
    );
  });

  it("any well-formed decimal string with ≤ exponent decimals parses exactly", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 999_999_999 }), fc.integer({ min: 0, max: 99 }), (major, frac) => {
        const s = `${major}.${String(frac).padStart(2, "0")}`;
        expect(parseAmountToMinor(s, "INR")).toBe(major * 100 + frac);
      }),
      { numRuns: 2000 },
    );
  });
});
