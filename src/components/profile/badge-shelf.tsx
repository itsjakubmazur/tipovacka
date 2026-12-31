import { Lock } from "lucide-react";
import { BeltArt } from "@/components/belt/belt-art";
import { BadgeIcon } from "@/components/profile/badge-icon";
import { SectionHeading } from "@/components/ui/section-heading";
import { getPlayedSeason } from "@/lib/data/leaderboard";
import { getMySeasonStats } from "@/lib/data/my-season-stats";
import { getBelt } from "@/lib/data/rivalry";
import { OCTAGON } from "@/lib/logo";
import { badgeShelf, type BadgeProgress } from "@/lib/season-stats";
import { cn } from "@/lib/utils";

/** Everything there is to win this season. What you have is painted, what you
 * do not is a grey shape with the way to it written next to it. */
export async function BadgeShelf({ userId }: { userId: string }) {
  const season = await getPlayedSeason();
  const [stats, belt] = await Promise.all([getMySeasonStats(userId, season), getBelt().catch(() => null)]);
  const badges = badgeShelf(stats).sort((a, b) => Number(b.earned) - Number(a.earned) || b.progress - a.progress);
  const earned = badges.filter((badge) => badge.earned).length;

  return (
    <section className="flex flex-col gap-2">
      <SectionHeading>
        Odznaky
        <span className="tabular-nums text-neutral-600 dark:text-neutral-400">
          {earned} z {badges.length}
        </span>
      </SectionHeading>
      <div className="mat-surface rounded-xl border">
        {belt && belt.holderId !== userId && (
          <div className="flex items-center gap-4 border-b border-line p-4">
            <BeltArt className="belt-locked w-28 shrink-0 sm:w-40" />
            <div className="min-w-0">
              <h3 className="flex items-center gap-1.5 font-semibold">
                <Lock aria-hidden className="size-4 shrink-0" />
                Pás šampiona
              </h3>
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                Drží ho {belt.nickname}. Vyhraj příští galavečer a je tvůj.
              </p>
            </div>
          </div>
        )}
        <ul className="grid gap-x-6 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {badges.map((badge) => (
            <li key={badge.key} className="flex min-h-18 items-center gap-3 py-2">
              <Medal badge={badge} />
              <div className="min-w-0">
                <h3 className={cn("text-sm", badge.earned ? "font-semibold" : "font-medium text-neutral-600 dark:text-neutral-300")}>
                  {badge.label}
                  <span className="sr-only">{badge.earned ? ", získaný" : ", zatím zamčený"}</span>
                </h3>
                {!badge.earned && <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">{badge.missing}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** An octagon like the ring in the logo. A locked one draws only as much of its
 * edge as has been earned so far. */
function Medal({ badge }: { badge: BadgeProgress }) {
  return (
    <span className="relative flex size-14 shrink-0 items-center justify-center">
      <svg aria-hidden viewBox="-4 -4 108 108" className="absolute inset-0">
        <path d={OCTAGON} className={badge.earned ? "fill-accent" : "fill-raised stroke-black/15 dark:stroke-white/15"} strokeWidth={badge.earned ? 0 : 6} />
        {!badge.earned && badge.progress > 0 && (
          <path d={OCTAGON} fill="none" pathLength={1} strokeDasharray={`${badge.progress} 1`} strokeWidth={6} className="stroke-foreground" />
        )}
      </svg>
      <BadgeIcon badge={badge.key} className={cn("relative size-6", badge.earned ? "text-black" : "text-neutral-500 dark:text-neutral-400")} />
      {!badge.earned && (
        <span className="absolute -bottom-0.5 -right-0.5 flex size-5 items-center justify-center bg-surface text-neutral-600 dark:text-neutral-300">
          <Lock aria-hidden className="size-3.5" />
        </span>
      )}
    </span>
  );
}
