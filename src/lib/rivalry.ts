/** The two season-two games layered over tipping: the champion's belt and the
 * one-on-one duels.
 *
 * Neither is stored. Both are replayed from the finished boards every time, so
 * a corrected result corrects the belt and the duel table along with it, and
 * there is nothing to keep in step. For that to work the draw must never move
 * once made: it depends only on who had sent tips by the deadline, on earlier
 * draws, and on a shuffle seeded by the gala's own id. */

export type GalaResult = {
  id: string;
  label: string;
  /** ISO */
  date: string;
  completed: boolean;
  /** Everyone who sent a tip; null until the deadline. Not the same as the
   * board, which drops whoever tipped only a fight that was called off. */
  tippers: string[] | null;
  /** best first, tiebreaks already applied */
  board: { userId: string; points: number }[];
};

/** The first season; its champion is handed the belt to start with. */
export const FIRST_SEASON = 2026;

// UTC on purpose: season_leaderboard derives the season the same way.
export const seasonOf = (iso: string) => new Date(iso).getUTCFullYear();

export type BeltReign = {
  userId: string;
  /** gala it was won at; null for the season-one title */
  galaId: string | null;
  label: string;
  /** galas won while already holding it */
  defenses: number;
};

/** Everyone who has held the belt, oldest first. The last one holds it now.
 *
 * It changes hands only when someone else wins a gala outright on the board.
 * A gala the holder sits out still counts - the belt is on the line every
 * night, which is the reason to turn up. */
export function beltHistory(firstChampionId: string | null, galas: GalaResult[]): BeltReign[] {
  if (!firstChampionId) return [];
  const reigns: BeltReign[] = [
    { userId: firstChampionId, galaId: null, label: `Sezóna ${FIRST_SEASON}`, defenses: 0 },
  ];
  for (const gala of duelGalas(galas)) {
    const winner = gala.board[0];
    if (!gala.completed || !winner) continue;
    const holder = reigns[reigns.length - 1];
    if (holder.userId === winner.userId) holder.defenses += 1;
    else reigns.push({ userId: winner.userId, galaId: gala.id, label: gala.label, defenses: 0 });
  }
  return reigns;
}

/** What the last finished gala did to the belt. Null before the first one. */
export function lastBeltNight(firstChampionId: string | null, galas: GalaResult[]) {
  const played = duelGalas(galas).filter((g) => g.completed && g.board.length > 0);
  const gala = played.at(-1);
  if (!gala || !firstChampionId) return null;
  const before = beltHistory(firstChampionId, played.slice(0, -1)).at(-1)!;
  const after = beltHistory(firstChampionId, played).at(-1)!;
  return {
    gala,
    winnerId: after.userId,
    previousId: before.userId,
    changed: before.userId !== after.userId,
    defenses: after.defenses,
  };
}

/** Galas these games are played at, in the order they happened. */
function duelGalas(galas: GalaResult[]): GalaResult[] {
  return sorted(galas).filter((g) => seasonOf(g.date) > FIRST_SEASON);
}

function sorted(galas: GalaResult[]): GalaResult[] {
  return [...galas].sort((a, b) => Date.parse(a.date) - Date.parse(b.date) || a.id.localeCompare(b.id));
}

/** b is null when the player was left over: they face the party's average. */
export type Pairing = { a: string; b: string | null };

export type DuelOutcome = "a" | "b" | "draw";

export type Duel = Pairing & {
  galaId: string;
  pointsA: number;
  pointsB: number;
  /** null while the gala is still to be graded */
  outcome: DuelOutcome | null;
};

const SHUFFLES = 300;

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pairKey = (a: string, b: string | null) => (b === null ? `${a}|` : [a, b].sort().join("|"));

/** Draws one gala: a few hundred seeded shuffles, keeping the one with the
 * fewest rematches (facing the average twice counts as a rematch too). */
export function drawPairs(players: string[], seed: string, met: Map<string, number>): Pairing[] {
  const pool = [...new Set(players)].sort();
  if (pool.length < 2) return [];
  const random = seededRandom(hash(seed));

  let best: Pairing[] = [];
  let bestCost = Infinity;
  for (let round = 0; round < SHUFFLES && bestCost > 0; round++) {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const pairs: Pairing[] = [];
    let cost = 0;
    for (let i = 0; i < pool.length; i += 2) {
      const pair = { a: pool[i], b: pool[i + 1] ?? null };
      pairs.push(pair);
      cost += (met.get(pairKey(pair.a, pair.b)) ?? 0) ** 2;
    }
    if (cost < bestCost) {
      best = pairs;
      bestCost = cost;
    }
  }
  return best;
}

/** Every duel drawn so far, gala by gala.
 *
 * Drawn at the deadline from those who tipped, so nobody is left waiting for
 * an opponent who never turned up. */
export function playDuels(galas: GalaResult[]): Duel[] {
  const met = new Map<string, number>();
  const duels: Duel[] = [];
  for (const gala of duelGalas(galas)) {
    if (!gala.tippers) continue;
    const points = new Map(gala.board.map((row) => [row.userId, row.points]));
    const average = averagePoints(gala.board);
    for (const pair of drawPairs(gala.tippers, gala.id, met)) {
      const key = pairKey(pair.a, pair.b);
      met.set(key, (met.get(key) ?? 0) + 1);
      const pointsA = points.get(pair.a) ?? 0;
      const pointsB = pair.b === null ? average : points.get(pair.b) ?? 0;
      const outcome = pointsA === pointsB ? "draw" : pointsA > pointsB ? "a" : "b";
      duels.push({ ...pair, galaId: gala.id, pointsA, pointsB, outcome: gala.completed ? outcome : null });
    }
  }
  return duels;
}

/** The party's average, rounded to whole points like every other score. */
export function averagePoints(board: { points: number }[]): number {
  if (board.length === 0) return 0;
  return Math.round(board.reduce((sum, row) => sum + row.points, 0) / board.length);
}

export const DUEL_WIN = 2;
export const DUEL_DRAW = 1;

/** What finished duels are worth in the season standings; losers are left out. */
export function duelPoints(duels: Duel[]): { galaId: string; userId: string; points: number }[] {
  return duels.flatMap((duel) => {
    if (!duel.outcome) return [];
    const winners = duel.outcome === "draw" ? [duel.a, duel.b] : [duel.outcome === "a" ? duel.a : duel.b];
    const points = duel.outcome === "draw" ? DUEL_DRAW : DUEL_WIN;
    // null is the party's average, which collects nothing
    return winners.flatMap((userId) => (userId === null ? [] : [{ galaId: duel.galaId, userId, points }]));
  });
}

export type DuelRecord = {
  userId: string;
  wins: number;
  draws: number;
  losses: number;
  /** 2 for a win, 1 for a draw */
  score: number;
  /** tipping points for minus against, the tiebreak */
  difference: number;
};

export function duelTable(duels: Duel[]): DuelRecord[] {
  const table = new Map<string, DuelRecord>();
  const add = (userId: string, result: "wins" | "draws" | "losses", difference: number) => {
    const row =
      table.get(userId) ?? { userId, wins: 0, draws: 0, losses: 0, score: 0, difference: 0 };
    row[result] += 1;
    row.score += result === "wins" ? DUEL_WIN : result === "draws" ? DUEL_DRAW : 0;
    row.difference += difference;
    table.set(userId, row);
  };
  for (const duel of duels) {
    if (!duel.outcome) continue;
    const diff = duel.pointsA - duel.pointsB;
    add(duel.a, duel.outcome === "a" ? "wins" : duel.outcome === "draw" ? "draws" : "losses", diff);
    if (duel.b !== null) {
      add(duel.b, duel.outcome === "b" ? "wins" : duel.outcome === "draw" ? "draws" : "losses", -diff);
    }
  }
  return [...table.values()].sort(
    (a, b) => b.score - a.score || b.difference - a.difference || b.wins - a.wins || a.userId.localeCompare(b.userId)
  );
}
