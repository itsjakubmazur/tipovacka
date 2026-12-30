import { describe, expect, it } from "vitest";
import { beltHistory, drawPairs, duelPoints, duelTable, playDuels, type GalaResult } from "./rivalry";

const gala = (n: number, date: string, board: [string, number][], completed = true): GalaResult => ({
  id: `g${n}`,
  label: `OKTAGON ${n}`,
  date,
  completed,
  tippers: completed ? board.map(([userId]) => userId) : null,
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

  it("draws only at the deadline, from those who tipped", () => {
    const next = gala(101, "2027-01-16T18:00:00Z", [], false);
    expect(playDuels([history, next])).toEqual([]);
    const locked = { ...next, tippers: ["a", "b", "c"], board: [] };
    const duels = playDuels([history, locked]);
    expect(duels.flatMap((d) => [d.a, d.b]).filter(Boolean).sort()).toEqual(["a", "b", "c"]);
    expect(duels.every((d) => d.outcome === null)).toBe(true);
  });

  it("keeps the pairs when a called-off fight drops someone from the board", () => {
    const g101 = full(101, "2027-01-16T18:00:00Z", players);
    const pairs = (g: GalaResult) => playDuels([g]).map((d) => [d.a, d.b]);
    expect(pairs({ ...g101, board: g101.board.slice(1) })).toEqual(pairs(g101));
  });

  it("avoids rematches across a season's worth of galas", () => {
    const galas = [history];
    for (let i = 0; i < 6; i++) galas.push(full(101 + i, `2027-0${i + 1}-16T18:00:00Z`, players));
    const seen = playDuels(galas).map((d) => [d.a, d.b ?? ""].sort().join("|"));
    expect(seen.length - new Set(seen).size).toBeLessThanOrEqual(6);
  });

  it("scores 2 for a win, 1 for a draw", () => {
    const won = playDuels([gala(101, "2027-01-16T18:00:00Z", [["a", 10], ["b", 4]])]);
    expect(duelTable(won).map((r) => [r.userId, r.score, r.difference])).toEqual([["a", 2, 6], ["b", 0, -6]]);
    const even = playDuels([gala(101, "2027-01-16T18:00:00Z", [["a", 4], ["b", 4]])]);
    expect(duelTable(even).map((r) => r.score)).toEqual([1, 1]);
  });

  it("pays the season bonus only for finished duels, and never to the average", () => {
    const g101 = gala(101, "2027-01-16T18:00:00Z", [["a", 10], ["b", 4]]);
    expect(duelPoints(playDuels([g101]))).toEqual([{ galaId: "g101", userId: "a", points: 2 }]);
    expect(duelPoints(playDuels([{ ...g101, completed: false }]))).toEqual([]);
    const even = playDuels([gala(101, "2027-01-16T18:00:00Z", [["a", 4], ["b", 4]])]);
    expect(duelPoints(even).map((d) => d.points)).toEqual([1, 1]);
    const odd = duelPoints(playDuels([full(102, "2027-02-16T18:00:00Z", names(3))]));
    expect(odd.every((d) => d.userId !== null)).toBe(true);
    expect(odd.reduce((sum, d) => sum + d.points, 0)).toBeLessThanOrEqual(4);
  });
});
