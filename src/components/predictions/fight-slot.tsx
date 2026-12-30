"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronDown, Star } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";
import { splitName } from "@/lib/fighter-name";
import { METHOD_LABELS } from "@/lib/method-labels";
import { pointsLabel } from "@/lib/score-breakdown";
import { cn } from "@/lib/utils";
import type { Fight } from "@/lib/types";

/** One fight on the card: the full tipping card while it is still ahead, one
 * line once it is over.
 *
 * Eleven graded cards ran past 8 000 px on a phone, and all anyone wants from
 * them is who won and what it was worth. The full card is a tap away.
 *
 * A fight graded while you are looking is different - that is the moment the
 * whole evening is for. It stays open and takes the result on the spot. */
export function FightSlot({
  fight,
  points,
  pickedId,
  isBold,
  untipped,
  children,
}: {
  fight: Fight;
  points: number | null;
  pickedId: string | null;
  isBold: boolean;
  /** archive galas were never tipped, so a missing tip means nothing there */
  untipped: "missed" | "never";
  children: React.ReactNode;
}) {
  const over = fight.status === "completed";
  const [open, setOpen] = useState(!over);
  const [mounted, setMounted] = useState(!over);
  const [landed, setLanded] = useState(false);
  const wasOver = useRef(over);

  useEffect(() => {
    if (over && !wasOver.current) {
      setLanded(true);
      navigator.vibrate?.([20, 60, 40]);
    }
    wasOver.current = over;
  }, [over]);

  if (!over || landed) {
    return <div className={cn("rounded-xl", landed && "result-land")}>{children}</div>;
  }

  const hit = points != null && points > 0;
  const winner = fight.winner_fighter_id === fight.fighter_b.id ? fight.fighter_b : fight.fighter_a;
  const loser = winner === fight.fighter_a ? fight.fighter_b : fight.fighter_a;
  const decided = Boolean(fight.winner_fighter_id);
  const photo = winner.photo_url ?? winner.fight_card_photo_url;
  const how = [
    fight.method ? METHOD_LABELS[fight.method] : "Bez výsledku",
    fight.result_round ? `${fight.result_round}. kolo` : null,
  ].filter(Boolean).join(", ");

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setMounted(true);
          setOpen((v) => !v);
        }}
        className="mat-surface mat-surface-interactive flex h-20 w-full items-stretch overflow-hidden text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        {/* the one whose hand was raised; the other man is a line of text */}
        <span className="relative w-20 shrink-0 overflow-hidden bg-raised">
          {photo && !winner.is_tba && (
            <Image src={photo} alt="" width={160} height={224} sizes="112px" className="absolute left-1/2 top-1.5 h-[185%] w-auto max-w-none -translate-x-1/2 object-contain object-top" />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col justify-center px-3">
          <span className="flex min-w-0 items-baseline gap-2">
            <span className="display-type truncate text-2xl leading-tight">{splitName(winner.name).last}</span>
            <span className={cn("min-w-0 truncate text-sm text-neutral-600 dark:text-neutral-400", decided && "line-through")}>
              {splitName(loser.name).last}
            </span>
          </span>
          <span className="truncate text-sm text-neutral-600 dark:text-neutral-400">
            {how}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2 pr-3">
          {pickedId && isBold && <Star className="size-4 text-yellow-700 dark:text-accent" fill="currentColor" aria-label="jistotka" />}
          {points != null ? (
            <span
              className={cn(
                "display-type min-w-10 px-2 py-1 text-center text-2xl leading-tight tabular-nums",
                hit ? "mat-green" : "text-neutral-500 dark:text-neutral-400"
              )}
              aria-label={pointsLabel(points, isBold) ?? undefined}
            >
              {hit ? `+${isBold ? points * 2 : points}` : "0"}
            </span>
          ) : (
            untipped === "missed" && <span className="text-sm text-neutral-600 dark:text-neutral-400">bez tipu</span>
          )}
          <ChevronDown
            className={cn(
              "size-4 text-neutral-600 transition-transform duration-300 ease-out motion-reduce:transition-none dark:text-neutral-400",
              open && "rotate-180"
            )}
          />
        </span>
      </button>
      <Reveal open={open}>
        {/* built on the first tap: ten hidden cards with photos are not free */}
        {mounted && <div className="pt-2">{children}</div>}
      </Reveal>
    </div>
  );
}
