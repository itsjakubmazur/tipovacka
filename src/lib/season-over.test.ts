import { describe, expect, it } from "vitest";
import { isSeasonOver } from "./season-over";

const now = new Date("2026-12-30T00:30:00Z");
const last = { event_date: "2026-12-29T17:00:00Z", status: "completed" };

describe("isSeasonOver", () => {
  it("is over once the last December gala is completed", () => {
    const next = { event_date: "2027-02-06T17:00:00Z", status: "draft" };
    expect(isSeasonOver(2026, [next, last], now)).toBe(true);
  });

  it("stays open while the last gala isn't graded", () => {
    expect(isSeasonOver(2026, [{ ...last, status: "locked" }], now)).toBe(false);
  });

  it("stays open while a hidden draft is still to come this year", () => {
    const early = { event_date: "2026-12-05T17:00:00Z", status: "completed" };
    expect(isSeasonOver(2026, [early, { ...last, status: "draft" }], now)).toBe(false);
  });

  it("doesn't end the season in a mid-year break", () => {
    const june = { event_date: "2026-06-20T17:00:00Z", status: "completed" };
    expect(isSeasonOver(2026, [june], new Date("2026-07-01T00:00:00Z"))).toBe(false);
  });

  it("treats past years as over and future ones as not", () => {
    expect(isSeasonOver(2025, [], now)).toBe(true);
    expect(isSeasonOver(2027, [], now)).toBe(false);
  });
});
