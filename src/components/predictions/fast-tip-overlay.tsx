"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Check, Hand, Pointer, Star, X, Zap } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { FightLabel } from "@/components/fights/fight-label";
import { TaleOfTape } from "@/components/fights/tale-of-tape";
import { FightMatchup } from "@/components/predictions/fight-matchup";
import { PILL } from "@/lib/pills";
import { METHOD_LABELS } from "@/lib/method-labels";
import { persistFotnTip, persistTip } from "@/lib/persist-tip";
import { dequeueTip } from "@/lib/tip-queue";
import type { Fight, Method, Prediction } from "@/lib/types";

const SWIPE_THRESHOLD = 60; // px of horizontal drag that commits a fight change
const TAP_SLOP = 8; // movement under this stays a tap, not a swipe
const AUTO_ADVANCE_MS = 500;
const HINT_MS = 2200; // how long the how-to hint lingers before auto-fading

type LocalTip = { winnerId: string | null; method: Method | null; round: number | null };

function tipComplete(t: LocalTip): boolean {
  return Boolean(t.winnerId && t.method && (t.method === "DECISION" || t.round !== null));
}

/** In-page fast-tipping: a full-screen swipe carousel launched from the
 * event header (no route change - opens/closes instantly and never
 * leaves the page, so saved tips are reflected on close without a
 * reload). Drag horizontally between fights, tap a fighter to pick,
 * pick method/round, auto-advances when a tip is complete. */
export function FastTipOverlay({
  eventId,
  userId,
  fights,
  initialPredictions,
  initialBoldFightId,
  fotnFights,
  initialFotnFightId,
  tippedCountable,
  totalCountable,
}: {
  eventId: string;
  userId: string;
  fights: Fight[];
  initialPredictions: Record<string, Prediction>;
  initialBoldFightId: string | null;
  /** the Fight of the Night shortlist - the swipe flow ends on it, otherwise
   * you finish the carousel at "hotovo" with two points still unclaimed */
  fotnFights: { id: string; fighterAName: string; fighterBName: string }[];
  initialFotnFightId: string | null;
  tippedCountable: number;
  totalCountable: number;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* An icon, not a second full-width button. Side by side with "Upravit
          tipy" the two read as equal routes to the same place, and the swipe
          carousel is the shortcut - the one you take when you already know the
          card. The title carries the explanation on hover and for screen
          readers. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Rychlá tipovačka — swipe bez detailů"
        aria-label="Rychlá tipovačka, swipe bez detailů"
        className="mat-surface flex w-12 shrink-0 items-center justify-center rounded-xl border text-yellow-700 outline-none transition-colors hover:border-neutral-400 focus-visible:ring-2 focus-visible:ring-accent dark:text-accent dark:hover:border-neutral-500"
      >
        <Zap className="size-5" />
      </button>
      {open &&
        createPortal(
          <FastTipCarousel
            eventId={eventId}
            userId={userId}
            fights={fights}
            initialPredictions={initialPredictions}
            initialBoldFightId={initialBoldFightId}
            fotnFights={fotnFights}
            initialFotnFightId={initialFotnFightId}
            onClose={() => setOpen(false)}
          />,
          document.body
        )}
      {/* keeps the server-rendered counter honest before opening */}
      <span className="sr-only">
        {tippedCountable}/{totalCountable}
      </span>
    </>
  );
}

/** The last slide: the Fight of the Night bonus. Same shape as a fight slide -
 * one question, big tap targets - so finishing the swipe run actually finishes
 * the card instead of leaving two points on the table. */
function FotnSlide({
  width,
  fights,
  pickedId,
  onPick,
}: {
  width: string;
  fights: { id: string; fighterAName: string; fighterBName: string }[];
  pickedId: string | null;
  onPick: (fightId: string) => void;
}) {
  return (
    <div style={{ width }} className="flex h-full shrink-0 flex-col overflow-y-auto px-4 pb-4">
      <div className="pb-3 pt-1 text-center">
        <p className="display-type text-4xl leading-tight">Zápas večera</p>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Který zápas bude podle tebe nejlepší? Trefa je za 2 body.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        {fights.map((fight) => {
          const picked = fight.id === pickedId;
          return (
            <button
              key={fight.id}
              type="button"
              onClick={() => onPick(fight.id)}
              className={cn(
                "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors",
                picked
                  ? "mat-accent font-semibold"
                  : "mat-surface border"
              )}
            >
              <span className="min-w-0 truncate">
                {fight.fighterAName} vs {fight.fighterBName}
              </span>
              {picked && <Check className="size-4 shrink-0" strokeWidth={3} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FastTipCarousel({
  eventId,
  userId,
  fights,
  initialPredictions,
  initialBoldFightId,
  fotnFights,
  initialFotnFightId,
  onClose,
}: {
  eventId: string;
  userId: string;
  fights: Fight[];
  initialPredictions: Record<string, Prediction>;
  initialBoldFightId: string | null;
  fotnFights: { id: string; fighterAName: string; fighterBName: string }[];
  initialFotnFightId: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const supabase = createClient();

  const [boldFightId, setBoldFightId] = useState<string | null>(initialBoldFightId);
  const [fotnId, setFotnId] = useState<string | null>(initialFotnFightId);

  // The bonus rides along as one extra slide at the end. Everything below
  // counts in slides, not fights, so the progress bar and the swipe bounds
  // don't need to know which kind of slide they're on.
  const hasFotn = fotnFights.length > 0;
  const slideCount = fights.length + (hasFotn ? 1 : 0);
  const fotnIndex = fights.length;

  const [index, setIndex] = useState(() => {
    const firstUntipped = fights.findIndex((f) => !initialPredictions[f.id]);
    return firstUntipped >= 0 ? firstUntipped : 0;
  });
  const [tips, setTips] = useState<Record<string, LocalTip>>(() =>
    Object.fromEntries(
      fights.map((f) => {
        const p = initialPredictions[f.id];
        return [
          f.id,
          {
            winnerId: p?.predicted_winner_id ?? null,
            method: p?.predicted_method ?? null,
            round: p?.predicted_round ?? null,
          },
        ];
      })
    )
  );
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  // hint shows every open, fades on first touch or after HINT_MS
  const [hint, setHint] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const pending = useRef<Set<Promise<unknown>>>(new Set());
  const drag = useRef<{ startX: number; moved: boolean } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setHint(false), HINT_MS);
    return () => clearTimeout(t);
  }, []);

  const tippedFights = useMemo(
    () => fights.filter((f) => tipComplete(tips[f.id])).length,
    [fights, tips]
  );
  const tippedCount = tippedFights + (hasFotn && fotnId ? 1 : 0);
  const done = tippedCount === slideCount;

  function persist(fightId: string, next: LocalTip) {
    if (!tipComplete(next)) return;
    setError(null);
    const p = (async () => {
      const { error } = await persistTip({
        userId,
        fightId,
        winnerId: next.winnerId!,
        method: next.method!,
        round: next.round,
      });
      if (error) setError("Uložení se nepodařilo.");
      window.dispatchEvent(
        new CustomEvent("tip-state-changed", { detail: { fightId, tipped: !error } })
      );
    })();
    pending.current.add(p);
    p.finally(() => pending.current.delete(p));
  }

  function update(fightId: string, partial: Partial<LocalTip>) {
    setTips((prev) => {
      const next = { ...prev[fightId], ...partial };
      if (partial.method === "DECISION") next.round = null;
      persist(fightId, next);
      if (tipComplete(next)) {
        const i = fights.findIndex((f) => f.id === fightId);
        if (i >= 0 && i < slideCount - 1) {
          setTimeout(() => setIndex((cur) => (cur === i ? cur + 1 : cur)), AUTO_ADVANCE_MS);
        }
      }
      return { ...prev, [fightId]: next };
    });
  }

  function toggleBold(fightId: string) {
    const willBe = boldFightId !== fightId; // tapping the current bold clears it
    setBoldFightId(willBe ? fightId : null);
    setError(null);
    // keep the underlying fight cards in sync live (they listen for this)
    window.dispatchEvent(
      new CustomEvent("bold-state-changed", { detail: { fightId: willBe ? fightId : null } })
    );
    const p = (async () => {
      const { error } = willBe
        ? await supabase
            .from("bold_picks")
            .upsert({ event_id: eventId, user_id: userId, fight_id: fightId }, { onConflict: "event_id,user_id" })
        : await supabase.from("bold_picks").delete().eq("event_id", eventId).eq("user_id", userId);
      if (error) setError("Uložení jistotky se nepodařilo.");
    })();
    pending.current.add(p);
    p.finally(() => pending.current.delete(p));
  }

  function pickFotn(fightId: string) {
    const willBe = fotnId !== fightId; // tapping the current pick clears it
    setFotnId(willBe ? fightId : null);
    setError(null);
    window.dispatchEvent(new CustomEvent("fotn-state-changed", { detail: { picked: willBe } }));
    const p = (async () => {
      const { error } = willBe
        ? await persistFotnTip({ userId, eventId, fightId })
        : await supabase
            .from("bonus_predictions")
            .delete()
            .eq("event_id", eventId)
            .eq("user_id", userId);
      if (error) setError("Uložení zápasu večera se nepodařilo.");
      else if (!willBe) dequeueTip("fotn", eventId, userId);
    })();
    pending.current.add(p);
    p.finally(() => pending.current.delete(p));
  }

  async function close() {
    // wait for in-flight saves so the page below reflects them on refresh
    await Promise.allSettled([...pending.current]);
    onClose();
    router.refresh();
  }

  // pointer drag between fights
  function onPointerDown(e: React.PointerEvent) {
    if (hint) setHint(false);
    drag.current = { startX: e.clientX, moved: false };
    setDragging(true);
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!drag.current) return;
    const delta = e.clientX - drag.current.startX;
    if (Math.abs(delta) > TAP_SLOP) drag.current.moved = true;
    // rubber-band at the ends
    const atStart = index === 0 && delta > 0;
    const atEnd = index === slideCount - 1 && delta < 0;
    setDragX(atStart || atEnd ? delta / 3 : delta);
  }
  function onPointerUp() {
    if (!drag.current) return;
    const delta = dragX;
    setDragging(false);
    setDragX(0);
    if (delta <= -SWIPE_THRESHOLD && index < slideCount - 1) setIndex((i) => i + 1);
    else if (delta >= SWIPE_THRESHOLD && index > 0) setIndex((i) => i - 1);
    // reset moved flag on next tick so the click that follows is judged correctly
    setTimeout(() => {
      if (drag.current) drag.current = { startX: 0, moved: false };
    }, 0);
    drag.current = null;
  }

  function pick(fightId: string, fn: () => void) {
    // ignore the click that ends a swipe gesture
    if (drag.current?.moved) return;
    if (hint) setHint(false);
    fn();
  }

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-background">
      {/* top bar */}
      <div className="flex items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <button
          type="button"
          onClick={close}
          aria-label="Zavřít"
          className="rounded-full p-2 text-neutral-500 dark:text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
        >
          <X className="size-5" />
        </button>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{ width: `${(tippedCount / slideCount) * 100}%` }}
          />
        </div>
        <span className="text-sm font-semibold tabular-nums">
          {tippedCount}/{slideCount}
        </span>
      </div>

      {/* carousel track */}
      <div
        className="relative flex-1 touch-pan-y overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div
          className={cn("flex h-full", !dragging && "transition-transform duration-300 ease-out")}
          style={{
            width: `${slideCount * 100}%`,
            transform: `translateX(calc(${(-index * 100) / slideCount}% + ${dragX}px))`,
          }}
        >
          {fights.map((fight) => (
            <FightSlide
              key={fight.id}
              fight={fight}
              tip={tips[fight.id]}
              isBold={boldFightId === fight.id}
              width={`${100 / slideCount}%`}
              onPickWinner={(id) => pick(fight.id, () => update(fight.id, { winnerId: id }))}
              onPickMethod={(m) => pick(fight.id, () => update(fight.id, { method: m }))}
              onPickRound={(r) => pick(fight.id, () => update(fight.id, { round: r }))}
              onToggleBold={() => pick(fight.id, () => toggleBold(fight.id))}
            />
          ))}
          {hasFotn && (
            <FotnSlide
              width={`${100 / slideCount}%`}
              fights={fotnFights}
              pickedId={fotnId}
              onPick={(fightId: string) => pick(fightId, () => pickFotn(fightId))}
            />
          )}
        </div>
      </div>

      {/* dots */}
      <div className="flex flex-wrap justify-center gap-1.5 px-4 py-2">
        {fights.map((f, i) => (
          <button
            key={f.id}
            type="button"
            aria-label={`Zápas ${i + 1}`}
            onClick={() => setIndex(i)}
            className={cn(
              "size-2 rounded-full transition-colors",
              i === index
                ? "bg-accent"
                : tipComplete(tips[f.id])
                  ? "bg-neutral-400 dark:bg-neutral-500"
                  : "bg-black/10 dark:bg-white/10"
            )}
          />
        ))}
        {hasFotn && (
          <button
            type="button"
            aria-label="Zápas večera"
            onClick={() => setIndex(fotnIndex)}
            className={cn(
              "flex size-2 items-center justify-center rounded-full transition-colors",
              index === fotnIndex
                ? "bg-accent"
                : fotnId
                  ? "bg-neutral-400 dark:bg-neutral-500"
                  : "bg-black/10 dark:bg-white/10"
            )}
          />
        )}
      </div>

      {error && <p className="px-4 pb-1 text-center text-sm text-red-600">{error}</p>}

      {done && (
        <div className="px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={close}
            className="mat-accent flex w-full items-center justify-center gap-2 rounded-full border py-3 text-sm font-semibold"
          >
            <Check className="size-4" strokeWidth={3} />
            Hotovo, máš tipnuto vše
          </button>
        </div>
      )}

      {/* how-to hint: shows every open, non-blocking (taps pass through),
          fades on first touch or after HINT_MS */}
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-0 z-10 flex items-center justify-center transition-opacity duration-500",
          hint ? "opacity-100" : "opacity-0"
        )}
      >
        <div className="flex items-center gap-8 bg-black px-7 py-5 text-white">
          <span className="flex flex-col items-center gap-1.5 text-xs font-medium">
            <Pointer className="size-7 text-accent" />
            Klepni na vítěze
          </span>
          <span className="flex flex-col items-center gap-1.5 text-xs font-medium">
            <Hand className="size-7 text-accent" />
            Potáhni na další
          </span>
        </div>
      </div>
    </div>
  );
}

function FightSlide({
  fight,
  tip,
  isBold,
  width,
  onPickWinner,
  onPickMethod,
  onPickRound,
  onToggleBold,
}: {
  fight: Fight;
  tip: LocalTip;
  isBold: boolean;
  width: string;
  onPickWinner: (id: string) => void;
  onPickMethod: (m: Method) => void;
  onPickRound: (r: number) => void;
  onToggleBold: () => void;
}) {
  return (
    <div style={{ width }} className="h-full shrink-0 overflow-y-auto px-4 pb-4">
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <div className="cut bg-surface">
          <div className="flex min-h-12 items-center px-4">
            <FightLabel fight={fight} />
          </div>
          <FightMatchup
            fight={fight}
            onPick={onPickWinner}
            highlight={tip.winnerId ? [{ fighterId: tip.winnerId, tone: "accent" }] : undefined}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(METHOD_LABELS) as Method[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onPickMethod(m)}
                aria-pressed={tip.method === m}
                className={cn(
                  "min-h-12 text-sm font-semibold",
                  tip.method === m ? "mat-accent border" : PILL
                )}
              >
                {METHOD_LABELS[m]}
              </button>
            ))}
          </div>
          {tip.method && tip.method !== "DECISION" && (
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${fight.rounds}, minmax(0, 1fr))` }}>
              {Array.from({ length: fight.rounds }, (_, i) => i + 1).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onPickRound(r)}
                  aria-pressed={tip.round === r}
                  className={cn(
                    "min-h-12 text-sm font-semibold",
                    tip.round === r ? "mat-accent border" : PILL
                  )}
                >
                  {r}. kolo
                </button>
              ))}
            </div>
          )}
        </div>

        {tip.winnerId && (
          <button
            type="button"
            onClick={onToggleBold}
            className={cn(
              "flex items-center justify-center gap-2 rounded-full border min-h-12 text-sm font-semibold transition-colors",
              isBold
                ? "mat-accent-soft border text-yellow-700 dark:text-accent"
                : "mat-pill border text-neutral-600 hover:border-accent dark:text-neutral-300"
            )}
          >
            <Star className="size-4" fill={isBold ? "currentColor" : "none"} />
            {isBold ? "Jistotka ×2, body dvakrát" : "Dát jistotku (body ×2)"}
          </button>
        )}

        <TaleOfTape fight={fight} />
      </div>
    </div>
  );
}
