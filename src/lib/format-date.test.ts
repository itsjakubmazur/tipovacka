import { describe, expect, it } from "vitest";
import { clockTime, longDateTime, shortDateTime, shortDay } from "./format-date";

describe("format-date", () => {
  it("formats in Prague time, winter and summer", () => {
    expect(longDateTime("2027-01-16T17:00:00Z")).toBe("16. ledna 2027 v 18:00");
    expect(shortDateTime("2026-08-01T16:30:00Z")).toBe("so 1. 8. 18:30");
  });
  it("rolls to the next day past Prague midnight, with a 00 hour", () => {
    expect(shortDay("2026-12-31T23:05:00Z")).toBe("pá 1. 1.");
    expect(clockTime("2026-12-31T23:05:00Z")).toBe("00:05");
  });
});
