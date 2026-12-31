import { describe, expect, it } from "vitest";
import { displayWidth } from "@/lib/display-width";
import { fighterGauges } from "@/lib/fighter-gauges";

const fight = (outcome: "win" | "loss" | "draw" | "no_contest", result_type: string | null = null) => ({ outcome, result_type });

describe("fighterGauges", () => {
  it("counts shares of real fights and leaves no contests out", () => {
    const [wins, finishes] = fighterGauges(
      [fight("win", "KO"), fight("win", "DEC"), fight("win", "SUB"), fight("loss", "KO"), fight("no_contest")],
      null
    );
    expect(wins).toMatchObject({ value: 0.75, text: "3 z 4" });
    expect(finishes.value).toBeCloseTo(2 / 3);
    expect(finishes.text).toBe("2 z 3");
  });

  it("says there is no data instead of drawing a zero", () => {
    for (const gauge of fighterGauges([], null)) expect(gauge).toMatchObject({ value: null, text: "bez dat" });
  });

  it("keeps a real zero apart from missing data", () => {
    const takedowns = fighterGauges([], { hits: 10, significant_hits: 4, takedowns: 0, takedown_attempts: 3, submission_attempts: 0, targets: {} })[3];
    expect(takedowns).toMatchObject({ value: 0, text: "0 z 3 pokusů" });
  });
});

describe("displayWidth", () => {
  it("ignores accents and case", () => {
    expect(displayWidth("Vémola")).toBeCloseTo(displayWidth("VEMOLA"));
    expect(displayWidth("Vlk")).toBeLessThan(displayWidth("Vémola"));
  });
});
