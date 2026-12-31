import { describe, expect, it } from "vitest";
import { badgeShelf, seasonBadges, type SeasonStats } from "@/lib/season-stats";

const stats = (over: Partial<SeasonStats> = {}) =>
  ({
    events: [], nights: [], eventWins: 0, perfectCards: 0, streak: 0, totalGraded: 0, accuracy: 0, exactHits: 0,
    oddsClassified: 0, underdogShare: 0, boldUnderdogHits: 0, mainEventStreak: 0, soloHits: 0,
    ...over,
  }) as SeasonStats;

describe("badgeShelf", () => {
  it("tells a newcomer what every badge takes", () => {
    const shelf = badgeShelf(stats());
    expect(shelf).toHaveLength(10);
    for (const badge of shelf) {
      expect(badge.earned).toBe(false);
      expect(badge.missing).not.toBe("");
      expect(badge.progress).toBe(0);
    }
  });

  it("agrees with the badges shown elsewhere", () => {
    const some = stats({ eventWins: 2, streak: 4, exactHits: 2 });
    expect(seasonBadges(some)).toEqual([
      { key: "king", label: "Král večera ×2" },
      { key: "streak", label: "Na vlně (4 v řadě)" },
    ]);
    expect(badgeShelf(some).find((b) => b.key === "sniper")).toMatchObject({ earned: false, progress: 2 / 3 });
  });
});
