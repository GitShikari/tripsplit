import { describe, expect, it } from "vitest";
import { buildUpiLink, upiAmount } from "./upi";

describe("UPI deep link", () => {
  it("formats amounts with exactly two decimals", () => {
    expect(upiAmount(290_000)).toBe("2900.00");
    expect(upiAmount(3333)).toBe("33.33");
    expect(upiAmount(5)).toBe("0.05");
  });

  it("URL-encodes every value", () => {
    const link = buildUpiLink({ upiId: "aman@okaxis", name: "Aman & Co", amountMinor: 120_050, note: "Rajasthan trip" });
    expect(link).toBe("upi://pay?pa=aman%40okaxis&pn=Aman%20%26%20Co&am=1200.50&cu=INR&tn=Rajasthan%20trip");
  });
});
