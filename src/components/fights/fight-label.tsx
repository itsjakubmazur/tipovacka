import { weightClassLabel } from "@/lib/weight-classes";
import type { Fight } from "@/lib/types";

/** The one line above every fight: what is at stake, then the division. */
export function FightLabel({ fight, rematch }: { fight: Fight; rematch?: boolean }) {
  const voided = fight.status === "cancelled" || fight.status === "no_contest";
  const kind = [fight.is_main_event ? "Hlavní zápas" : null, fight.is_title_fight ? "o titul" : null].filter(Boolean).join(" ");
  const tba = fight.fighter_a.is_tba || fight.fighter_b.is_tba;
  return (
    <p className="min-w-0 truncate text-sm text-neutral-600 dark:text-neutral-400">
      {voided && <strong className="mr-2 text-red-700 dark:text-red-400">Zrušeno</strong>}
      {kind && <strong className="mr-2 inline-block text-foreground first-letter:uppercase">{kind}</strong>}
      {!voided && !kind && rematch && <strong className="mr-2 text-foreground">Odveta</strong>}
      {!voided && tba ? "Soupeři ještě nejsou známí" : weightClassLabel(fight.weight_class)}
    </p>
  );
}
