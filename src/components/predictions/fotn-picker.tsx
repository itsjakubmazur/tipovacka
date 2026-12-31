"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/ui/reveal";
import { goToStartovne } from "@/lib/startovne";
import { persistFotnTip } from "@/lib/persist-tip";
import { queuedTip, TIP_QUEUE_EVENT } from "@/lib/tip-queue";

type FightOption = { id: string; fighterAName: string; fighterBName: string };

export function FotnPicker({
  eventId,
  userId,
  fights,
  initialFightId,
  initialPoints,
  locked,
  gated = false,
  actualFight,
}: {
  eventId: string;
  userId: string;
  fights: FightOption[];
  initialFightId: string | null;
  initialPoints: number | null;
  locked: boolean;
  /** startovné is not paid yet */
  gated?: boolean;
  actualFight?: { fighterAName: string; fighterBName: string } | null;
}) {
  // Open by default exactly when there's still something to do: it's the last
  // thing on the card, and a collapsed one-line row at the bottom of eleven
  // fight cards is the easiest thing in the app to scroll past.
  const [open, setOpen] = useState(!locked && !gated && !initialFightId);
  const [pickedId, setPickedId] = useState<string | null>(initialFightId);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    function restore() {
      const tip = queuedTip("fotn", eventId, userId);
      setWaiting(tip !== null);
      if (tip?.kind === "fotn") setPickedId(tip.fightId);
    }
    restore();
    window.addEventListener(TIP_QUEUE_EVENT, restore);
    return () => window.removeEventListener(TIP_QUEUE_EVENT, restore);
  }, [eventId, userId]);

  async function pick(fightId: string) {
    if (locked || !fightId) return;
    if (gated) return goToStartovne();
    setPickedId(fightId);
    setSaving(true);
    setError(null);
    const { error, queued } = await persistFotnTip({ userId, eventId, fightId });
    setSaving(false);
    if (error) {
      setError("Uložení se nepodařilo.");
      return;
    }
    setWaiting(queued);
    setSaved(!queued);
    setTimeout(() => setSaved(false), 1500);
    // the tip bar up top counts this as part of "natipováno", so tell it
    window.dispatchEvent(new CustomEvent("fotn-state-changed", { detail: { picked: true } }));
  }

  if (fights.length === 0) return null;

  const pickedFight = fights.find((f) => f.id === pickedId);

  return (
    <div
      className={cn(
        "rounded-xl border px-4",
        // an outstanding action looks like one - same accent treatment the
        // startovné card uses when it needs something from you
        !locked && !gated && !pickedId
          ? "mat-accent-soft"
          : "mat-surface border"
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-14 w-full items-center justify-between gap-3 text-left text-sm font-semibold"
      >
        <span className="flex shrink-0 items-center gap-2">
          Zápas večera
          {!locked && !pickedId && (
            <span className="mat-accent rounded-full px-1.5 py-0.5 text-xs font-bold">
              +2 b.
            </span>
          )}
        </span>
        {!open && pickedFight && (
          <span className="min-w-0 flex-1 truncate text-right font-normal text-neutral-600 dark:text-neutral-300">
            {pickedFight.fighterAName} vs {pickedFight.fighterBName}
          </span>
        )}
        <ChevronDown className={cn("size-4 shrink-0 transition-transform duration-300 motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      <Reveal open={open}>
        <div className="flex flex-col gap-2 pb-4">
          <div className="flex flex-col gap-1.5">
            {fights.map((fight) => (
              <button
                key={fight.id}
                type="button"
                disabled={locked}
                onClick={() => pick(fight.id)}
                className={cn(
                  "min-h-11 rounded-xl border px-3 py-2 text-left text-sm transition-colors disabled:cursor-not-allowed",
                  pickedId === fight.id
                    ? "mat-accent font-semibold"
                    : "bg-surface border-line hover:bg-raised"
                )}
              >
                {fight.fighterAName} vs {fight.fighterBName}
              </button>
            ))}
          </div>
          {locked && actualFight && (
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <Trophy className="size-3.5 shrink-0 text-yellow-700 dark:text-accent" />
              Vyhlášený zápas večera:{" "}
              <span className="text-yellow-700 dark:text-accent">
                {actualFight.fighterAName} vs {actualFight.fighterBName}
              </span>
            </p>
          )}
          <div className="min-h-5 text-sm text-neutral-600 dark:text-neutral-300">
            {locked && initialPoints != null
              ? initialPoints > 0
                ? `Trefeno! +${initialPoints} b.`
                : "Netrefeno."
              : saving
                ? "Ukládám…"
                : waiting
                  ? "Bez signálu, tip čeká v telefonu."
                  : saved
                    ? "Uloženo."
                    : null}
            {error && <span className="text-red-600">{error}</span>}
          </div>
        </div>
      </Reveal>
    </div>
  );
}
