import { describe, expect, it } from "vitest";
import { isPrepaid, paymentMessage } from "./startovne";

describe("paymentMessage", () => {
  it("keeps only what every bank accepts", () => {
    expect(paymentMessage("OKTAGON 101", "Tygr z Garáže 🐯")).toBe("OKTAGON 101 Tygr z Garaze");
    expect(paymentMessage("OKTAGON 101", "A*ACC:%2A")).toBe("OKTAGON 101 AACC:2A");
  });
  it("fits the 60 characters a QR Platba message may have", () => {
    expect(paymentMessage("OKTAGON 101", "x".repeat(80))).toHaveLength(60);
  });
});

describe("isPrepaid", () => {
  it("needs both startovné and the new rule", () => {
    expect(isPrepaid({ payouts_enabled: true, prepaid: true })).toBe(true);
    expect(isPrepaid({ payouts_enabled: false, prepaid: true })).toBe(false);
    expect(isPrepaid({ payouts_enabled: true, prepaid: false })).toBe(false);
  });
});
