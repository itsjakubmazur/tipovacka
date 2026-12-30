import { cn } from "@/lib/utils";

/** Rank on a board: a number big enough to be the ornament itself. The top
 * three carry their metal. */
const METAL = ["text-yellow-700 dark:text-accent", "text-neutral-500 dark:text-neutral-300", "text-amber-800 dark:text-amber-500"];

export function RankMedal({ rank }: { rank: number }) {
  return (
    <span
      aria-label={`${rank}. místo`}
      className={cn("display-type w-7 shrink-0 text-center text-2xl leading-none tabular-nums", METAL[rank - 1] ?? "text-foreground")}
    >
      {rank}
    </span>
  );
}
