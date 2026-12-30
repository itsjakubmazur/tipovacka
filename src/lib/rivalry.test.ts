import { describe, expect, it } from "vitest";
import { beltHistory, drawPairs, duelTable, playDuels, type GalaResult } from "./rivalry";

const gala = (n: number, date: string, board: [string, number][], completed = true): GalaResult => ({
  id: `g${n}`,
  label: `OKTAGON ${n}`,
  date,
  completed,
  board: board.map(([userId, points]) => ({ userId, points })),
});
const names = (n: number) => Array.from({ length: n }, (_, i) => `p${String(i).padStart(2, "0")}`);
const full = (n: number, date: string, players: string[], completed = true) =>
  gala(n, date, players.map((p, i) => [p, 30 - i]), completed);

describe("belt", () => {
  const season1 = gala(100, "2026-12-28T18:00:00Z", [["x", 20]]);

  it("starts with the season-one champion and ignores season-one galas", () => {
    expect(beltHistory("kalich", [season1])).toEqual([
      { userId: "kalich", galaId: null, label: "Sezóna 2026", defenses: 0 },
    ]);
    expect(beltHistory(null, [season1])).toEqual([]);
  });

  it("counts defenses, changes hands, and waits for grading", () => {
    const reigns = beltHistory("k", [
      gala(103, "2027-03-01T18:00:00Z", [["z", 9]], false),
      gala(102, "2027-02-01T18:00:00Z", [["m", 9], ["k", 8]]),
      gala(101, "2027-01-16T18:00:00Z", [["k", 9], ["m", 8]]),
    ]);
    expect(reigns.map((r) => [r.userId, r.defenses])).toEqual([["k", 1], ["m", 0]]);
  });
});

describe("draw", () => {
  it("is deterministic, whatever order the players arrive in", () => {
    const players = names(15);
    expect(drawPairs(players, "g101", new Map())).toEqual(
      drawPairs([...players].reverse(), "g101", new Map())
    );
  });

  it("gives everyone exactly one duel, with one player against the average when odd", () => {
    const pairs = drawPairs(names(15), "g101", new Map());
    expect(pairs).toHaveLength(8);
    expect(pairs.filter((p) => p.b === null)).toHaveLength(1);
    expect(new Set(pairs.flatMap((p) => [p.a, p.b]).filter(Boolean)).size).toBe(15);
  });
});

describe("duels", () => {
  const players = names(15);
  const history = full(100, "2026-12-28T18:00:00Z", players);

  it("does not redraw a gala once later ones are added", () => {
    const g101 = full(101, "2027-01-16T18:00:00Z", players);
    const g102 = full(102, "2027-02-16T18:00:00Z", players.slice(0, 9));
    const before = playDuels([history, g101]).map((d) => [d.a, d.b]);
    const after = playDuels([history, g101, g102]).filter((d) => d.galaId === "g101");
    expect(after.map((d) => [d.a, d.b])).toEqual(before);
  });

  it("draws the next gala before anyone tips, but not the one after it", () => {
    const duels = playDuels([
      history,
      gala(101, "2027-01-16T18:00:00Z", [], false),
      gala(102, "2027-02-16T18:00:00Z", [], false),
    ]);
    expect(new Set(duels.map((d) => d.galaId))).toEqual(new Set(["g101"]));
    expect(duels.every((d) => d.outcome === null)).toBe(true);
  });

  it("avoids rematches across a season's worth of galas", () => {
    const galas = [history];
    for (let i = 0; i < 6; i++) galas.push(full(101 + i, `2027-0${i + 1}-16T18:00:00Z`, players));
    const seen = playDuels(galas).map((d) => [d.a, d.b ?? ""].sort().join("|"));
    expect(seen.length - new Set(seen).size).toBeLessThanOrEqual(6);
  });

  it("a no-show loses, two no-shows cancel out, a newcomer meets the average", () => {
    const two = [gala(100, "2026-12-28T18:00:00Z", [["a", 5], ["b", 4]])];
    const forfeit = playDuels([...two, gala(101, "2027-01-16T18:00:00Z", [["a", 0], ["new", 10]])]);
    expect(duelTable(forfeit).map((r) => [r.userId, r.wins, r.losses, r.difference])).toEqual([
      ["new", 1, 0, 5],
      ["a", 1, 0, 0],
      ["b", 0, 1, 0],
    ]);
    const nobody = playDuels([...two, gala(101, "2027-01-16T18:00:00Z", [["new", 10]])]);
    expect(duelTable(nobody).map((r) => r.userId)).toEqual(["new"]);
  });
});
