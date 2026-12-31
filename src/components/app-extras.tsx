import { createClient } from "@/lib/supabase/server";
import { getBelt } from "@/lib/data/rivalry";
import { getEventsListShared } from "@/lib/data/events-list";
import { getEventShared } from "@/lib/data/event-detail";
import { AppBadge } from "@/components/app-badge";
import { BeltCeremony } from "@/components/belt/belt-ceremony";
import { StartovneAnnouncement } from "@/components/startovne-announcement";
import { TipQueueSync } from "@/components/predictions/tip-queue-sync";

/** What runs on every page for someone signed in: sending tips made without
 * signal, the number on the app icon and the belt changing hands. None of it
 * may take a page down, so a failed read just leaves its part out. */
export async function AppExtras() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return null;

  const [belt, missing, prepaidNext] = await Promise.all([
    getBelt().catch(() => null),
    missingTips(supabase, user.id).catch(() => null),
    nextGalaIsPrepaid().catch(() => false),
  ]);
  const previous = belt?.history.at(-2)?.nickname ?? null;

  return (
    <>
      <TipQueueSync userId={user.id} />
      {prepaidNext && <StartovneAnnouncement />}
      {missing && <AppBadge {...missing} />}
      {belt && (
        <BeltCeremony
          stamp={`${belt.reign.galaId ?? "season"}:${belt.reign.defenses}`}
          holder={belt.nickname}
          previous={previous}
          label={belt.reign.label}
          defenses={belt.reign.defenses}
          isMe={belt.holderId === user.id}
        />
      )}
    </>
  );
}

/** False while a gala people started tipping under the old rules is still open:
 * announcing the new ones then would be wrong. */
async function nextGalaIsPrepaid(): Promise<boolean> {
  const { events } = await getEventsListShared();
  const open = events
    .filter((e) => e.status === "upcoming" && !e.is_archive && e.lock_at && new Date(e.lock_at) > new Date())
    .sort((a, b) => Date.parse(a.event_date) - Date.parse(b.event_date))[0];
  return !open || open.prepaid;
}

async function missingTips(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { events } = await getEventsListShared();
  const now = new Date();
  const open = events
    .filter((e) => e.status === "upcoming" && !e.is_archive && e.lock_at && new Date(e.lock_at) > now)
    .sort((a, b) => Date.parse(a.event_date) - Date.parse(b.event_date))[0];
  if (!open) return { untippedFightIds: [], fotnMissing: false, lockAtIso: null };

  const { fights } = await getEventShared(open.id);
  const tippable = fights.filter((f) => f.status === "scheduled" && !f.fighter_a.is_tba && !f.fighter_b.is_tba);
  if (tippable.length === 0) return { untippedFightIds: [], fotnMissing: false, lockAtIso: null };
  const [{ data: tips }, { data: fotn }] = await Promise.all([
    supabase.from("predictions").select("fight_id").eq("user_id", userId).in("fight_id", tippable.map((f) => f.id)),
    supabase.from("bonus_predictions").select("predicted_fotn_fight_id").eq("user_id", userId).eq("event_id", open.id).maybeSingle(),
  ]);
  const tipped = new Set((tips ?? []).map((t) => t.fight_id));
  return {
    untippedFightIds: tippable.filter((f) => !tipped.has(f.id)).map((f) => f.id),
    fotnMissing: !fotn,
    lockAtIso: open.lock_at,
  };
}
