import { unstable_cache } from "next/cache";
import type { BeltNight } from "@/lib/chat-topics";
import { createCachedClient } from "@/lib/supabase/cached";
import { getIsSeasonOver, getSeasonLeaderboard } from "@/lib/data/leaderboard";
import {
  beltHistory,
  duelTable,
  FIRST_SEASON,
  lastBeltNight,
  playDuels,
  seasonOf,
  type BeltReign,
  type Duel,
  type DuelRecord,
  type GalaResult,
} from "@/lib/rivalry";

const SAFETY_NET_SECONDS = 300;
const PAGE = 1000;

type BoardRow = {
  event_id: string;
  user_id: string;
  points: number;
  fights_correct_winner: number;
  perfect_card: boolean;
  earliest_prediction_at: string | null;
};

export const getGalaResults = unstable_cache(
  async (): Promise<GalaResult[]> => {
    const supabase = createCachedClient();
    const { data: events, error } = await supabase
      .from("events")
      .select("id, number, name, event_date, status, lock_at")
      .eq("is_archive", false)
      .order("event_date", { ascending: true });
    // Throwing keeps a failed read out of the cache - an empty answer would
    // take the belt off its holder for five minutes.
    if (error) throw new Error(`rivalry events: ${error.message}`);
    if (!events?.length) return [];

    // Tips are secret until the deadline, and so is who has sent any. This
    // client bypasses RLS, so the open galas are left out by hand.
    const now = Date.now();
    // A draft whose date has passed was called off; left in, it would hold up
    // every later draw as "not finished yet".
    const real = events.filter(
      (e) => e.event_date && !(e.status === "draft" && Date.parse(e.event_date) < now)
    );
    const visible = real.filter(
      (e) => e.status === "completed" || (e.status !== "draft" && e.lock_at && Date.parse(e.lock_at) <= now)
    );
    const rows: BoardRow[] = [];
    for (let from = 0; visible.length > 0; from += PAGE) {
      const { data, error: boardError } = await supabase
        .from("event_leaderboard")
        .select("event_id, user_id, points, fights_correct_winner, perfect_card, earliest_prediction_at")
        .in("event_id", visible.map((e) => e.id))
        .order("event_id")
        .order("points", { ascending: false })
        .order("fights_correct_winner", { ascending: false })
        .order("perfect_card", { ascending: false })
        .order("earliest_prediction_at", { ascending: true, nullsFirst: false })
        .order("user_id")
        .range(from, from + PAGE - 1);
      if (boardError) throw new Error(`rivalry boards: ${boardError.message}`);
      rows.push(...((data ?? []) as BoardRow[]));
      if ((data ?? []).length < PAGE) break;
    }

    // Who is in the duel draw. Only season two on, where duels are played.
    const drawn = visible.filter((e) => seasonOf(e.event_date) > FIRST_SEASON).map((e) => e.id);
    const tippers = new Map(drawn.map((id) => [id, new Set<string>()]));
    for (let from = 0; drawn.length > 0; from += PAGE) {
      const { data, error: tipsError } = await supabase
        .from("predictions")
        .select("id, user_id, fights!inner(event_id)")
        .in("fights.event_id", drawn)
        .order("id")
        .range(from, from + PAGE - 1);
      if (tipsError) throw new Error(`rivalry tippers: ${tipsError.message}`);
      for (const tip of (data ?? []) as unknown as { user_id: string; fights: { event_id: string } }[]) {
        tippers.get(tip.fights.event_id)?.add(tip.user_id);
      }
      if ((data ?? []).length < PAGE) break;
    }

    return real.map((event) => ({
      id: event.id,
      label: event.number ? `OKTAGON ${event.number}` : event.name,
      date: event.event_date,
      completed: event.status === "completed",
      tippers: tippers.has(event.id) ? [...tippers.get(event.id)!] : null,
      board: rows
        .filter((row) => row.event_id === event.id)
        .map((row) => ({ userId: row.user_id, points: row.points })),
    }));
  },
  ["rivalry-galas-2"],
  { tags: ["leaderboard-global"], revalidate: SAFETY_NET_SECONDS }
);

const getNicknames = unstable_cache(
  async (): Promise<Record<string, string>> => {
    const { data, error } = await createCachedClient().from("profiles").select("id, nickname");
    if (error) throw new Error(`rivalry nicknames: ${error.message}`);
    return Object.fromEntries((data ?? []).map((p) => [p.id, p.nickname ?? "Bez přezdívky"]));
  },
  ["rivalry-nicknames"],
  { tags: ["leaderboard-global"], revalidate: SAFETY_NET_SECONDS }
);

export type Belt = {
  holderId: string;
  nickname: string;
  reign: BeltReign;
  history: (BeltReign & { nickname: string })[];
};

/** Who holds the belt and everyone who held it before. Null until the first
 * season has its champion. */
export async function getBelt(): Promise<Belt | null> {
  const [galas, names, over, standings] = await Promise.all([
    getGalaResults(),
    getNicknames(),
    getIsSeasonOver(FIRST_SEASON),
    getSeasonLeaderboard(FIRST_SEASON),
  ]);
  const history = beltHistory(over ? standings[0]?.user_id ?? null : null, galas).map((reign) => ({
    ...reign,
    nickname: names[reign.userId] ?? "Bez přezdívky",
  }));
  const reign = history.at(-1);
  return reign ? { holderId: reign.userId, nickname: reign.nickname, reign, history } : null;
}

/** The last finished gala from the belt's point of view, for the kecárna. */
export async function getBeltNight(): Promise<BeltNight | null> {
  const [galas, names, over, standings] = await Promise.all([
    getGalaResults(),
    getNicknames(),
    getIsSeasonOver(FIRST_SEASON),
    getSeasonLeaderboard(FIRST_SEASON),
  ]);
  const night = lastBeltNight(over ? standings[0]?.user_id ?? null : null, galas);
  return (
    night && {
      galaId: night.gala.id,
      label: night.gala.label,
      date: night.gala.date,
      winner: names[night.winnerId] ?? "Bez přezdívky",
      previous: names[night.previousId] ?? "Bez přezdívky",
      changed: night.changed,
      defenses: night.defenses,
    }
  );
}

export type NamedDuel = Duel & { nickA: string; nickB: string };
export type DuelSeason = {
  table: (DuelRecord & { nickname: string })[];
  /** the last gala that has been drawn */
  gala: { id: string; label: string; date: string; completed: boolean } | null;
  duels: NamedDuel[];
};

const AVERAGE = "Průměr party";

function named(duel: Duel, names: Record<string, string>): NamedDuel {
  return {
    ...duel,
    nickA: names[duel.a] ?? "Bez přezdívky",
    nickB: duel.b === null ? AVERAGE : names[duel.b] ?? "Bez přezdívky",
  };
}

/** One season's duel table plus the current round. */
export async function getDuelSeason(season: number): Promise<DuelSeason> {
  const [galas, names] = await Promise.all([getGalaResults(), getNicknames()]);
  const inSeason = new Map(galas.filter((g) => seasonOf(g.date) === season).map((g) => [g.id, g]));
  const duels = playDuels(galas).filter((d) => inSeason.has(d.galaId));
  const current = duels.length ? inSeason.get(duels[duels.length - 1].galaId)! : null;
  return {
    table: duelTable(duels).map((row) => ({ ...row, nickname: names[row.userId] ?? "Bez přezdívky" })),
    gala: current && { id: current.id, label: current.label, date: current.date, completed: current.completed },
    duels: duels.filter((d) => d.galaId === current?.id).map((d) => named(d, names)),
  };
}

/** One person's duel at one gala, turned so that they are always side A. */
export async function getMyDuel(galaId: string, userId: string): Promise<NamedDuel | null> {
  const [galas, names] = await Promise.all([getGalaResults(), getNicknames()]);
  const duel = playDuels(galas).find((d) => d.galaId === galaId && (d.a === userId || d.b === userId));
  if (!duel) return null;
  if (duel.a === userId) return named(duel, names);
  return named(
    {
      galaId: duel.galaId,
      a: userId,
      b: duel.a,
      pointsA: duel.pointsB,
      pointsB: duel.pointsA,
      outcome: duel.outcome === "a" ? "b" : duel.outcome === "b" ? "a" : duel.outcome,
    },
    names
  );
}
