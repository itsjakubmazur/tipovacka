import { unstable_cache } from "next/cache";
import { createCachedClient } from "@/lib/supabase/cached";
import type { Fight } from "@/lib/types";

// 5 minutes is a safety-net TTL in case a webhook delivery is ever lost -
// revalidateTag (fired from supabase/migrations/20260741000000_revalidation_webhooks.sql
// via /api/internal/revalidate) is the primary invalidation path.
const SAFETY_NET_SECONDS = 300;

export type EventRow = {
  id: string;
  number: number | null;
  name: string;
  subtitle: string | null;
  event_date: string;
  location: string | null;
  status: string;
  lock_at: string | null;
  image_url: string | null;
  actual_fotn_fight_id: string | null;
  payouts_enabled: boolean;
  /** startovné before the gala instead of after it - see lib/startovne.ts */
  prepaid: boolean;
  startovne_czk: number;
  payout_sent_to: string | null;
  is_archive: boolean;
  watch_party_enabled: boolean;
  watch_party_starts_at: string | null;
  watch_party_note: string | null;
};

export type FinalStandingRow = { user_id: string; nickname: string | null; points: number };

export type ConsensusPick = { fight_id: string; predicted_winner_id: string; profiles: { nickname: string } | null };

/** Everything about a gala that's identical for every viewer: the event
 * row, the fight card, final standings (once graded) and
 * everyone's picks (once locked, for the consensus badges). Deliberately
 * excludes anything scoped to the logged-in user - see PersonalizedEventData
 * in the page component for that half. */
export function getEventShared(eventId: string) {
  return unstable_cache(
    async () => {
      const supabase = createCachedClient();

      const { data: event } = await supabase
        .from("events")
        .select(
          `id, number, name, subtitle, event_date, location, status, lock_at, image_url,
           actual_fotn_fight_id, payouts_enabled, prepaid, startovne_czk, payout_sent_to, is_archive,
           watch_party_enabled, watch_party_starts_at, watch_party_note`
        )
        .eq("id", eventId)
        .single();

      if (!event) {
        return { event: null as EventRow | null, fights: [] as Fight[], finalStandings: [] as FinalStandingRow[], allPredictions: [] as ConsensusPick[] };
      }

      const locked =
        event.status === "completed" ||
        (event.lock_at ? new Date(event.lock_at) <= new Date() : false);

      const [{ data: fights }, { data: allPredictions }, { data: finalStandings }] =
        await Promise.all([
          supabase
            .from("fights")
            .select(
              `id, weight_class, is_title_fight, is_main_event, card_order, card_segment, rounds, status,
               winner_fighter_id, method, result_round, result_time, odds_fighter_a, odds_fighter_b,
               preview, weigh_in_a_kg, weigh_in_b_kg,
               fighter_a:fighters!fights_fighter_a_id_fkey(id, oktagon_fighter_id, name, nickname, photo_url, fight_card_photo_url, bio, record, oktagon_rank, oktagon_rank_change, oktagon_slug, weight_kg, height_cm, birth_date, nationality, flag_code, is_tba),
               fighter_b:fighters!fights_fighter_b_id_fkey(id, oktagon_fighter_id, name, nickname, photo_url, fight_card_photo_url, bio, record, oktagon_rank, oktagon_rank_change, oktagon_slug, weight_kg, height_cm, birth_date, nationality, flag_code, is_tba)`
            )
            .eq("event_id", eventId)
            .order("card_order", { ascending: false }),
          locked
            ? supabase
                .from("predictions")
                .select("fight_id, predicted_winner_id, profiles(nickname), fights!inner(event_id)")
                .eq("fights.event_id", eventId)
            : Promise.resolve({ data: null as ConsensusPick[] | null }),
          event.status === "completed"
            ? supabase
                .from("event_leaderboard")
                .select("user_id, nickname, points")
                .eq("event_id", eventId)
                .order("points", { ascending: false })
                .order("fights_correct_winner", { ascending: false })
                .order("perfect_card", { ascending: false })
                .order("earliest_prediction_at", { ascending: true, nullsFirst: false })
            : Promise.resolve({ data: null as FinalStandingRow[] | null }),
        ]);

      return {
        event: event as EventRow,
        fights: (fights ?? []) as unknown as Fight[],
        finalStandings: finalStandings ?? [],
        allPredictions: (allPredictions ?? []) as unknown as ConsensusPick[],
      };
    },
    ["event-shared-2", eventId],
    { tags: [`event-${eventId}`], revalidate: SAFETY_NET_SECONDS }
  )();
}
