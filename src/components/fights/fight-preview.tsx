import type { Fight } from "@/lib/types";

export function formatWeighIn(kg: number | null | undefined): string | null {
  return kg == null ? null : `${kg.toLocaleString("cs-CZ")}\u00a0kg`;
}

/** OKTAGON's own write-up of the matchup, set to be read. */
export function FightPreview({ fight }: { fight: Fight }) {
  return (
    <div className="flex max-w-[65ch] flex-col gap-3 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
      {fight.preview?.split("\n\n").map((paragraph, i) => <p key={i}>{paragraph}</p>)}
    </div>
  );
}
