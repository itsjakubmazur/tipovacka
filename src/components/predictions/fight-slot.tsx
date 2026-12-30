"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronDown, Star } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";
import { splitName } from "@/lib/fighter-name";
import { METHOD_LABELS } from "@/lib/method-labels";
import { pointsLabel, tipParts } from "@/lib/score-breakdown";
import { cn } from "@/lib/utils";
import { useCardView } from "@/components/predictions/card-view";
import type { Fight, Prediction } from "@/lib/types";

type RowProps = {
  fight: Fight;
  prediction: Prediction | null;
  isBold: boolean;
  /** archive galas were never tipped, so a missing tip means nothing there */
  untipped: "missed" | "never";
  children: React.ReactNode;
};

/** One fight on the card: the full tipping card while it is still ahead, one
 * line once it is over.
 *
 * Eleven graded cards ran past 8 000 px on a phone, and all anyone wants from
 * them is who won, what they had tipped and what it was worth. The full card
 * is a tap away - or always there, for whoever asked for "Rozbalit vše". The
 * main event of a graded gala never folds: it is the face of the page.
 *
 * A fight graded while you are looking is different - that is the moment the
 * whole evening is for. It stays open and takes the result on the spot. */
export function FightSlot({ headliner = false, ...row }: RowProps & { headliner?: boolean }) {
  const { fight, children } = row;
  const { full } = useCardView();
  const over = fight.status === "completed";
  const [landed, setLanded] = useState(false);
  const wasOver = useRef(over);

  useEffect(() => {
    if (over && !wasOver.current) {
      setLanded(true);
      navigator.vibrate?.([20, 60, 40]);
    }
    wasOver.current = over;
  }, [over]);

  if (!over || landed || headliner || full) {
    return <div className={cn("rounded-xl", landed && "result-land")}>{children}</div>;
  }

  return <FightRow {...row} />;
}

function FightRow({ fight, prediction, isBold, untipped, children }: RowProps) {
  const [open, setOpen] = useState(false);
  // built on the first tap: ten hidden cards with photos are not free
  const [mounted, setMounted] = useState(false);

  const points = prediction?.points ?? null;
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
        className="mat-surface mat-surface-interactive block w-full overflow-hidden text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <span className="flex h-20 items-stretch">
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
            {prediction && isBold && <Star className="size-4 text-yellow-700 dark:text-accent" fill="currentColor" aria-label="jistotka" />}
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
        </span>
        {prediction && (
          <span className="flex flex-wrap items-baseline gap-x-2 border-t border-line px-3 py-2 text-sm">
            <span className="text-neutral-600 dark:text-neutral-400">Tvůj tip</span>
            {tipParts(fight, prediction).map(({ text, ok }) => (
              // struck through as well: red and green alone are no use to everyone
              <span
                key={text}
                className={cn(
                  "font-semibold",
                  ok === true && "text-green-700 dark:text-green-400",
                  ok === false && "text-red-700 line-through dark:text-red-400"
                )}
              >
                {text}
              </span>
            ))}
          </span>
        )}
      </button>
      <Reveal open={open}>
        {mounted && <div className="pt-2">{children}</div>}
      </Reveal>
    </div>
  );
}
