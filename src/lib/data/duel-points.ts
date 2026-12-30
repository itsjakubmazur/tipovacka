import type { SupabaseClient } from "@supabase/supabase-js";
import { getGalaResults } from "@/lib/data/rivalry";
import { duelPoints, playDuels } from "@/lib/rivalry";

type Row = { event_id: string; user_id: string; points: number };
const key = (row: Row) => `${row.event_id}|${row.user_id}`;

/** Brings the stored duel bonuses in line with the results; season_leaderboard
 * adds them up. Rewrites only what differs, so a corrected result corrects the
 * bonus too. Returns the number of changes. */
export async function syncDuelPoints(db: SupabaseClient): Promise<number> {
  const wanted: Row[] = duelPoints(playDuels(await getGalaResults())).map((d) => ({
    event_id: d.galaId,
    user_id: d.userId,
    points: d.points,
  }));
  const { data, error } = await db.from("duel_points").select("event_id, user_id, points");
  if (error) throw new Error(`duel points, read: ${error.message}`);
  const stored = new Map((data as Row[]).map((row) => [key(row), row]));

  const changed = wanted.filter((row) => stored.get(key(row))?.points !== row.points);
  if (changed.length > 0) {
    const { error: writeError } = await db.from("duel_points").upsert(changed, { onConflict: "event_id,user_id" });
    if (writeError) throw new Error(`duel points, write: ${writeError.message}`);
  }
  const keep = new Set(wanted.map(key));
  const gone = [...stored.values()].filter((row) => !keep.has(key(row)));
  for (const row of gone) {
    const { error: deleteError } = await db
      .from("duel_points")
      .delete()
      .eq("event_id", row.event_id)
      .eq("user_id", row.user_id);
    if (deleteError) throw new Error(`duel points, delete: ${deleteError.message}`);
  }
  return changed.length + gone.length;
}
