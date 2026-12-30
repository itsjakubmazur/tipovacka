import type { SupabaseClient } from "@supabase/supabase-js";
import { beltTopic, duelsTopic, weighInTopic, type Topic, type Weighed } from "@/lib/chat-topics";
import { getBeltNight, getDuelSeason } from "@/lib/data/rivalry";
import { splitName } from "@/lib/fighter-name";
import { FIRST_SEASON } from "@/lib/rivalry";

const DAY = 86_400_000;

async function weighIns(db: SupabaseClient, now: number): Promise<(Topic | null)[]> {
  const { data: events, error } = await db
    .from("events")
    .select("id, number, name")
    .eq("is_archive", false)
    .eq("status", "upcoming")
    .gte("event_date", new Date(now).toISOString())
    .lte("event_date", new Date(now + 3 * DAY).toISOString());
  if (error) throw new Error(`chat topics, events: ${error.message}`);
  return Promise.all(
    (events ?? []).map(async (event) => {
      const { data, error: fightsError } = await db
        .from("fights")
        .select(
          `status, weigh_in_a_kg, weigh_in_b_kg,
           fighter_a:fighters!fights_fighter_a_id_fkey(name), fighter_b:fighters!fights_fighter_b_id_fkey(name)`
        )
        .eq("event_id", event.id)
        .eq("status", "scheduled");
      if (fightsError) throw new Error(`chat topics, fights: ${fightsError.message}`);
      const fights = (data ?? []) as unknown as {
        weigh_in_a_kg: number | null;
        weigh_in_b_kg: number | null;
        fighter_a: { name: string };
        fighter_b: { name: string };
      }[];
      return weighInTopic(
        { id: event.id, label: event.number ? `OKTAGON ${event.number}` : event.name },
        fights.map(
          (f): Weighed => ({
            a: splitName(f.fighter_a.name).last,
            b: splitName(f.fighter_b.name).last,
            kgA: f.weigh_in_a_kg,
            kgB: f.weigh_in_b_kg,
          })
        )
      );
    })
  );
}

/** Posts whatever has come up since the last tick. A topic already in the
 * thread is left alone unless a corrected result changed what it says. */
export async function postChatTopics(db: SupabaseClient, now = Date.now()): Promise<number> {
  const season = Math.max(new Date(now).getUTCFullYear(), FIRST_SEASON + 1);
  const [night, duels, weighed] = await Promise.all([getBeltNight(), getDuelSeason(season), weighIns(db, now)]);
  const topics = [beltTopic(night, now), duelsTopic(duels.gala, duels.duels), ...weighed].filter((t) => t !== null);
  if (topics.length === 0) return 0;

  const { data: posted, error } = await db
    .from("event_comments")
    .select("topic_key, body")
    .in("topic_key", topics.map((t) => t.key));
  if (error) throw new Error(`chat topics, read: ${error.message}`);
  const bodies = new Map((posted ?? []).map((row) => [row.topic_key as string, row.body as string]));

  const fresh = topics.filter((t) => !bodies.has(t.key));
  if (fresh.length > 0) {
    const { error: insertError } = await db.from("event_comments").upsert(
      fresh.map((t) => ({ topic_key: t.key, event_id: t.eventId, user_id: null, is_system: true, body: t.body })),
      // two ticks at once must not say it twice
      { onConflict: "topic_key", ignoreDuplicates: true }
    );
    if (insertError) throw new Error(`chat topics, insert: ${insertError.message}`);
  }
  for (const topic of topics) {
    // the draw never moves, but a nickname can; that is no reason to rewrite it
    if (!topic.key.startsWith("belt:") || !bodies.has(topic.key) || bodies.get(topic.key) === topic.body) continue;
    await db.from("event_comments").update({ body: topic.body }).eq("topic_key", topic.key);
  }
  return fresh.length;
}
