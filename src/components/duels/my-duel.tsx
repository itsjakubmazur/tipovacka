import { VersusPoster } from "@/components/leaderboard/versus-poster";
import Link from "next/link";
import { RivalTips, type RivalTip } from "@/components/duels/rival-tips";
import { splitName } from "@/lib/fighter-name";
import { tipParts } from "@/lib/score-breakdown";
import { createClient } from "@/lib/supabase/server";
import type { NamedDuel } from "@/lib/data/rivalry";
import type { Fight, Prediction } from "@/lib/types";

function verdict(duel: NamedDuel): string {
  if (duel.outcome === "draw") return "Remíza, každý bere +1 bod do sezóny.";
  if (duel.outcome === "a") return "Souboj je tvůj, +2 body do sezóny.";
  return `Tentokrát bere body do sezóny ${duel.nickB}.`;
}

/** The opponent's tips, main event first. Read as the signed-in viewer, so the
 * database itself keeps them back until the deadline. */
export async function loadRivalTips(
  eventId: string,
  rivalId: string,
  fights: Fight[],
  mine: Map<string, Prediction>
): Promise<RivalTip[]> {
  const supabase = await createClient();
  const [{ data: tips }, { data: bold }] = await Promise.all([
    supabase
      .from("predictions")
      .select("fight_id, predicted_winner_id, predicted_method, predicted_round, points, fights!inner(event_id)")
      .eq("fights.event_id", eventId)
      .eq("user_id", rivalId),
    supabase.from("bold_picks").select("fight_id").eq("user_id", rivalId).eq("event_id", eventId).maybeSingle(),
  ]);
  const byFight = new Map((tips ?? []).map((tip) => [tip.fight_id, tip as unknown as Prediction]));
  return fights
    .filter((fight) => fight.status !== "cancelled" && fight.status !== "no_contest" && byFight.has(fight.id))
    .sort((a, b) => Number(b.is_main_event) - Number(a.is_main_event) || b.card_order - a.card_order)
    .map((fight) => {
      const tip = byFight.get(fight.id)!;
      const [winner, ...how] = tipParts(fight, tip).map((part) => part.text);
      const own = mine.get(fight.id);
      return {
        fightId: fight.id,
        fight: `${splitName(fight.fighter_a.name).last} vs ${splitName(fight.fighter_b.name).last}`,
        winner,
        how: how.join(", "),
        bold: bold?.fight_id === fight.id,
        same: own ? own.predicted_winner_id === tip.predicted_winner_id : null,
      };
    });
}

/** The viewer's one-on-one for one gala, once it has been drawn. */
export function MyDuel({ eventId, duel, rivalTips }: { eventId: string; duel: NamedDuel; rivalTips: RivalTip[] }) {
  const lead = duel.pointsA === duel.pointsB ? null : duel.pointsA > duel.pointsB ? "a" : "b";
  return (
    <section className="cut bg-surface">
      <h2 className="px-4 py-3 text-sm font-semibold">Tvůj souboj</h2>
      <VersusPoster
        a={{ nick: "Ty", points: duel.pointsA }}
        b={{ nick: duel.nickB, points: duel.pointsB }}
        lead={lead}
      />
      <p className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-400">
        {duel.outcome
          ? verdict(duel)
          : duel.b === null
            ? "Vyšel ti volný los, hraješ proti průměru celé party."
            : "Průběžně. Kdo bude mít po posledním zápase víc bodů, bere +2 do sezóny."}{" "}
        <Link href="/leaderboard?view=duels" className="font-medium underline underline-offset-2">
          Tabulka soubojů
        </Link>
      </p>
      {rivalTips.length > 0 && <RivalTips eventId={eventId} nick={duel.nickB} tips={rivalTips} />}
    </section>
  );
}
