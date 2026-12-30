import { unstable_cache } from "next/cache";
import { createCachedClient } from "@/lib/supabase/cached";
import { getEventsListShared } from "@/lib/data/events-list";

type Face = { id: string; name: string; photo_url: string | null; fight_card_photo_url: string | null; flag_code: string | null };
export type FighterBoardRow = Face & { value: number };
export type FighterBoards = { finishes: FighterBoardRow[]; wins: FighterBoardRow[]; fights: FighterBoardRow[] };
export type UpcomingFight = { id: string; a: Face; b: Face };

const FACE = "id, name, photo_url, fight_card_photo_url, flag_code";
const PAGE = 1000;
const TOP = 5;

/** The archive's own records: who finishes, who wins, who turns up. Counted
 * once an hour over every fight we hold - it only changes after a gala. */
export const getFighterBoards = unstable_cache(
  async (): Promise<FighterBoards> => {
    const supabase = createCachedClient();
    const tally = new Map<string, { fights: number; wins: number; finishes: number }>();
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("fighter_oktagon_fights")
        .select("fighter_id, outcome, result_type")
        .order("fighter_id")
        .order("oktagon_fight_id")
        .range(from, from + PAGE - 1);
      if (error) throw new Error(`fighter boards: ${error.message}`);
      for (const row of data ?? []) {
        const t = tally.get(row.fighter_id) ?? { fights: 0, wins: 0, finishes: 0 };
        t.fights += 1;
        if (row.outcome === "win") {
          t.wins += 1;
          if (/^(KO|TKO|SUB)/i.test(row.result_type ?? "")) t.finishes += 1;
        }
        tally.set(row.fighter_id, t);
      }
      if ((data ?? []).length < PAGE) break;
    }

    const top = (key: "fights" | "wins" | "finishes") =>
      [...tally.entries()]
        .filter(([, t]) => t[key] > 0)
        .sort(([, a], [, b]) => b[key] - a[key] || a.fights - b.fights)
        .slice(0, TOP)
        .map(([id, t]) => ({ id, value: t[key] }));
    const picked = { finishes: top("finishes"), wins: top("wins"), fights: top("fights") };
    const ids = [...new Set(Object.values(picked).flat().map((r) => r.id))];
    if (ids.length === 0) return { finishes: [], wins: [], fights: [] };

    const { data: faces } = await supabase.from("fighters").select(FACE).in("id", ids);
    const byId = new Map(((faces ?? []) as Face[]).map((f) => [f.id, f]));
    const fill = (rows: { id: string; value: number }[]) =>
      rows.flatMap((r) => (byId.has(r.id) ? [{ ...byId.get(r.id)!, value: r.value }] : []));
    return { finishes: fill(picked.finishes), wins: fill(picked.wins), fights: fill(picked.fights) };
  },
  ["fighter-boards"],
  { tags: ["events-list"], revalidate: 3600 }
);

/** The card of the nearest gala that is open or running - never a draft. */
export async function getUpcomingCard(): Promise<{ eventId: string; label: string; fights: UpcomingFight[] } | null> {
  const { events } = await getEventsListShared();
  const next = events
    .filter((e) => !e.is_archive && e.status !== "draft" && e.status !== "completed")
    .sort((a, b) => Date.parse(a.event_date) - Date.parse(b.event_date))[0];
  if (!next) return null;
  const { getEventShared } = await import("@/lib/data/event-detail");
  const { fights } = await getEventShared(next.id);
  const shown = fights
    .filter((f) => f.status !== "cancelled" && !f.fighter_a.is_tba && !f.fighter_b.is_tba)
    .sort((a, b) => b.card_order - a.card_order)
    .map((f) => ({ id: f.id, a: f.fighter_a as Face, b: f.fighter_b as Face }));
  return shown.length > 0 ? { eventId: next.id, label: next.number ? `OKTAGON ${next.number}` : next.name, fights: shown } : null;
}
