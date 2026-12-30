import type { Fight } from "@/lib/types";

export function formatWeighIn(kg: number | null | undefined): string | null {
  return kg == null ? null : `${kg.toLocaleString("cs-CZ")}\u00a0kg`;
}

export function hasFightPreview(fight: Fight): boolean {
  return Boolean(fight.preview) || fight.weigh_in_a_kg != null || fight.weigh_in_b_kg != null;
}

/** What OKTAGON says about the matchup itself: the weigh-in and its write-up.
 * The weights are here as well as in the tale of the tape because the tape
 * gives way to the result once a fight is graded. */
export function FightPreview({ fight }: { fight: Fight }) {
  const weights = [
    { fighter: fight.fighter_a, kg: formatWeighIn(fight.weigh_in_a_kg) },
    { fighter: fight.fighter_b, kg: formatWeighIn(fight.weigh_in_b_kg) },
  ].flatMap(({ fighter, kg }) => (kg ? [{ fighter, kg }] : []));

  return (
    <div className="flex flex-col gap-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
      {weights.length > 0 && (
        <p>
          <span className="font-semibold text-black dark:text-white">Na váze:</span>{" "}
          {weights.map(({ fighter, kg }) => `${fighter.name}\u00a0${kg}`).join(" · ")}
        </p>
      )}
      {fight.preview?.split("\n\n").map((paragraph, i) => (
        <p key={i}>{paragraph}</p>
      ))}
    </div>
  );
}
