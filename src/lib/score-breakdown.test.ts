import { describe, expect, it } from "vitest";
import { extraTagsForTable } from "./revalidate-tags";
import { isPublicPath } from "./auth-paths";
import { pointsLabel, scoreBreakdown, tipParts } from "./score-breakdown";
import type { Fight, Prediction } from "./types";

const fight = {
  id: "f1",
  winner_fighter_id: "a",
  method: "KO/TKO",
  result_round: 2,
  fighter_a: { id: "a", name: "Jan Novak" },
  fighter_b: { id: "b", name: "Petr Svoboda" },
} as unknown as Fight;

describe("scoreBreakdown", () => {
  it("names a miss with the actual winner", () => {
    const prediction = {
      fight_id: "f1",
      predicted_winner_id: "b",
      predicted_method: "DECISION",
      predicted_round: null,
      points: 0,
    } satisfies Prediction;
    expect(scoreBreakdown(fight, prediction)).toContain("vyhrál Novak");
  });

  it("names a full hit", () => {
    const prediction = {
      fight_id: "f1",
      predicted_winner_id: "a",
      predicted_method: "KO/TKO",
      predicted_round: 2,
      points: 3,
    } satisfies Prediction;
    expect(scoreBreakdown(fight, prediction)).toBe("Vítěz, způsob i kolo");
  });
});

describe("tipParts", () => {
  const tip = (over: Partial<Prediction>): Prediction => ({
    fight_id: "f1", predicted_winner_id: "a", predicted_method: "KO/TKO", predicted_round: 2, points: 1, ...over,
  });
  const marks = (f: Fight, p: Prediction) => tipParts(f, p).map(({ text, ok }) => [text, ok]);

  it("marks each part on its own", () => {
    expect(marks(fight, tip({ predicted_round: 1 }))).toEqual([["Novak", true], ["KO/TKO", true], ["1. kolo", false]]);
  });
  it("counts nothing when the winner is wrong", () => {
    expect(marks(fight, tip({ predicted_winner_id: "b", points: 0 }))).toEqual([["Svoboda", false], ["KO/TKO", false], ["2. kolo", false]]);
  });
  it("treats a decision as one part", () => {
    const decision = { ...fight, method: "DECISION", result_round: null } as Fight;
    expect(marks(decision, tip({ predicted_method: "DECISION", predicted_round: null }))).toEqual([["Novak", true], ["na body", true]]);
  });
  it("marks nothing before grading", () => {
    expect(marks(fight, tip({ points: null })).every(([, ok]) => ok === null)).toBe(true);
  });
});

describe("pointsLabel", () => {
  it("doubles a jistotka", () => {
    expect(pointsLabel(3, true)).toBe("+6 b. (×2)");
  });
});

describe("extraTagsForTable", () => {
  it("fans out fight writes to the events list", () => {
    expect(extraTagsForTable("fights", "event-abc")).toEqual(["events-list", "leaderboard-global"]);
  });

  it("fans out predictions to the event board", () => {
    expect(extraTagsForTable("predictions", "event-abc")).toEqual([
      "leaderboard-event-abc",
      "leaderboard-global",
      "hall-of-fame",
    ]);
  });
});

describe("isPublicPath", () => {
  it("keeps login and share public", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/share/card")).toBe(true);
    expect(isPublicPath("/opengraph-image")).toBe(true);
    expect(isPublicPath("/api/cron-tick")).toBe(true);
  });

  it("gates the private card", () => {
    expect(isPublicPath("/events")).toBe(false);
    expect(isPublicPath("/profile")).toBe(false);
  });
});
