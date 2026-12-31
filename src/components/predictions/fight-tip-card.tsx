"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { FightMatchup } from "@/components/predictions/fight-matchup";
import { cn } from "@/lib/utils";
import { shortDateTime } from "@/lib/format-date";
import { FightLabel } from "@/components/fights/fight-label";
import { Reveal } from "@/components/ui/reveal";
import { METHOD_LABELS } from "@/lib/method-labels";
import { pointsLabel } from "@/lib/score-breakdown";
import { X, ChevronDown, CloudOff, Star, HelpCircle, Check, TriangleAlert } from "lucide-react";
import { goToStartovne } from "@/lib/startovne";
import { persistTip } from "@/lib/persist-tip";
import { dequeueTip, queuedTip, TIP_QUEUE_EVENT } from "@/lib/tip-queue";
import { FightDetail } from "@/components/fights/fight-detail";
import { clickPoint, type Point } from "@/components/octagon-overlay";
import { FightStatsPanel, hasAnyStats } from "@/components/fights/fight-stats-panel";
import { describeHistoryResult } from "@/lib/fighter-history";
import type { FighterCardSummary, PreviousMeeting } from "@/lib/data/card-extras";
import type { Fight, FightStats, Method, Prediction } from "@/lib/types";

const DETAIL_BUTTON =
  "flex min-h-12 flex-1 items-center justify-center gap-1.5 text-sm font-semibold outline-none transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground";

function Pill({
  active,
  disabled,
  outcome,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  /** on a graded fight, whether this part of the tip landed - said here, on
   * the choice itself, instead of in a sentence further down the card */
  outcome?: "hit" | "miss";
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex min-h-12 items-center justify-center rounded-sm px-2 text-sm font-semibold outline-none transition-[background-color,color,transform] duration-150 focus-visible:ring-2 focus-visible:ring-foreground motion-reduce:transition-none",
        !disabled && "active:scale-[0.97]",
        outcome === "hit"
          ? "mat-green"
          : outcome === "miss"
            ? "mat-danger text-red-800 line-through dark:text-red-300"
            : active
              ? "mat-accent"
              : "bg-raised text-foreground",
        disabled && !active && "opacity-45"
      )}
    >
      {children}
    </button>
  );
}

/** How the party split, and who stood where. Names are spelled out: there are
 * about fifteen of us, so it is a line or two, and it is exactly what everyone
 * wants to see. Only ever fetched after the lock, so it cannot leak a pick. */
function PartySplit({ a, b, pickedSide }: { a: string[]; b: string[]; pickedSide: "a" | "b" | null }) {
  const total = a.length + b.length;
  if (total === 0) return null;
  const share = Math.round((a.length / total) * 100);
  return (
    <div className="border-t border-line px-4 py-3">
      <div className="flex items-end justify-between gap-3">
        <span className="display-type text-2xl leading-none tabular-nums">{share} %</span>
        <span className="pb-0.5 text-sm text-neutral-600 dark:text-neutral-400">Jak tipovala parta</span>
        <span className="display-type text-2xl leading-none tabular-nums">{100 - share} %</span>
      </div>
      <div className="mt-2 flex h-2.5 gap-1" aria-hidden>
        {([["a", share], ["b", 100 - share]] as const).map(([side, width]) =>
          width > 0 ? (
            <span
              key={side}
              style={{ width: `${width}%` }}
              className={pickedSide === side ? "bg-accent" : "bg-neutral-400 dark:bg-neutral-500"}
            />
          ) : null
        )}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-4 text-sm leading-snug text-neutral-600 dark:text-neutral-300">
        <p>{a.join(", ") || "Nikdo"}</p>
        <p className="text-right">{b.join(", ") || "Nikdo"}</p>
      </div>
    </div>
  );
}

export function FightTipCard({
  fight,
  userId,
  eventId,
  initialPrediction,
  initialIsBold,
  locked,
  gated = false,
  consensus,
  history,
  previousMeeting,
  stats,
  revealIndex = 0,
}: {
  fight: Fight;
  userId: string;
  eventId?: string;
  initialPrediction: Prediction | null;
  initialIsBold?: boolean;
  locked: boolean;
  /** startovné is not paid yet: a tap on a pick leads there instead */
  gated?: boolean;
  consensus?: { fighterANames: string[]; fighterBNames: string[] };
  /** record and recent form in OKTAGON, keyed by fighter id */
  history?: Record<string, FighterCardSummary>;
  /** these two have already met in the cage */
  previousMeeting?: PreviousMeeting;
  /** what the tracking system logged - only ever present once it's over */
  stats?: FightStats;
  /** position on the card - the graded result bars wipe in one after another
   * down the page, so coming back mid-gala reads as a sequence of results
   * rather than a wall of green and red */
  revealIndex?: number;
}) {
  const supabase = createClient();

  const [winnerId, setWinnerId] = useState<string | null>(
    initialPrediction?.predicted_winner_id ?? null
  );
  const [method, setMethod] = useState<Method | null>(
    initialPrediction?.predicted_method ?? null
  );
  const [round, setRound] = useState<number | null>(
    initialPrediction?.predicted_round ?? null
  );
  const [isBold, setIsBold] = useState(initialIsBold ?? false);
  const [boldHelpOpen, setBoldHelpOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  // where the detail was opened from; it grows out of that spot
  const [detailFrom, setDetailFrom] = useState<Point | null>(null);
  const closeDetail = useCallback(() => setDetailFrom(null), []);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState(false);
  const [saved, setSaved] = useState(false);
  // "when did I last touch this tip" - the question everyone asks themselves
  // in the last hour before lock. Server value first, then whatever we just saved.
  const [savedAt, setSavedAt] = useState<string | null>(initialPrediction?.updated_at ?? null);
  const [error, setError] = useState<string | null>(null);
  // tipped without signal: kept in the phone until TipQueueSync sends it
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    function restore() {
      const tip = queuedTip("tip", fight.id, userId);
      setWaiting(tip !== null);
      if (tip?.kind !== "tip") return;
      setWinnerId(tip.winnerId);
      setMethod(tip.method);
      setRound(tip.round);
    }
    restore();
    window.addEventListener(TIP_QUEUE_EVENT, restore);
    return () => window.removeEventListener(TIP_QUEUE_EVENT, restore);
  }, [fight.id, userId]);

  // only one bold pick per event - when another card takes it, this
  // one has to visually let go without a server roundtrip
  useEffect(() => {
    function onBoldChanged(e: Event) {
      const detail = (e as CustomEvent<{ fightId: string | null }>).detail;
      setIsBold(detail.fightId === fight.id);
    }
    window.addEventListener("bold-state-changed", onBoldChanged);
    return () => window.removeEventListener("bold-state-changed", onBoldChanged);
  }, [fight.id]);

  async function toggleBold() {
    if (effectiveLocked || !eventId) return;
    setError(null);
    if (isBold) {
      const { error } = await supabase
        .from("bold_picks")
        .delete()
        .eq("event_id", eventId)
        .eq("user_id", userId);
      if (error) {
        setError("Uložení jistotky se nepodařilo.");
        return;
      }
      window.dispatchEvent(
        new CustomEvent("bold-state-changed", { detail: { fightId: null } })
      );
    } else {
      const { error } = await supabase
        .from("bold_picks")
        .upsert(
          { event_id: eventId, user_id: userId, fight_id: fight.id },
          { onConflict: "event_id,user_id" }
        );
      if (error) {
        setError("Uložení jistotky se nepodařilo.");
        return;
      }
      window.dispatchEvent(
        new CustomEvent("bold-state-changed", { detail: { fightId: fight.id } })
      );
    }
  }

  async function persist(next: {
    winnerId: string | null;
    method: Method | null;
    round: number | null;
  }) {
    if (!next.winnerId || !next.method) return;
    if (next.method !== "DECISION" && next.round === null) return;

    setSaving(true);
    setError(null);
    const { error, queued } = await persistTip({
      userId,
      fightId: fight.id,
      winnerId: next.winnerId,
      method: next.method,
      round: next.round,
    });
    setSaving(false);
    if (error) {
      setError("Uložení se nepodařilo.");
      return;
    }
    // the tip is in - pulse the card so it's felt, not just read
    setFlash(true);
    setTimeout(() => setFlash(false), 700);
    setSaved(true);
    setWaiting(queued);
    if (!queued) setSavedAt(new Date().toISOString());
    setTimeout(() => setSaved(false), 1500);
    window.dispatchEvent(
      new CustomEvent("tip-state-changed", { detail: { fightId: fight.id, tipped: true } })
    );
  }

  const voided = fight.status === "cancelled" || fight.status === "no_contest";
  const hasTba = fight.fighter_a.is_tba || fight.fighter_b.is_tba;
  const effectiveLocked = locked || voided || hasTba;

  // A pick only counts once winner + method (+ round unless decision) are
  // all set - until then nothing is saved. Surface that clearly so a
  // half-finished pick never *looks* done.
  const tipComplete = Boolean(winnerId) && Boolean(method) && (method === "DECISION" || round !== null);
  const tipInProgress = !effectiveLocked && Boolean(winnerId) && !tipComplete;

  function selectWinner(id: string) {
    if (effectiveLocked) return;
    if (gated) return goToStartovne();
    setWinnerId(id);
    persist({ winnerId: id, method, round });
  }

  function selectMethod(m: Method) {
    if (effectiveLocked) return;
    if (gated) return goToStartovne();
    setMethod(m);
    const nextRound = m === "DECISION" ? null : round;
    setRound(nextRound);
    persist({ winnerId, method: m, round: nextRound });
  }

  function selectRound(r: number) {
    if (effectiveLocked) return;
    if (gated) return goToStartovne();
    setRound(r);
    persist({ winnerId, method, round: r });
  }

  async function clearTip() {
    if (effectiveLocked) return;
    setSaving(true);
    setError(null);
    const { error } = await supabase
      .from("predictions")
      .delete()
      .eq("user_id", userId)
      .eq("fight_id", fight.id);
    setSaving(false);
    if (!error) dequeueTip("tip", fight.id, userId);
    if (error) {
      setError("Smazání se nepodařilo.");
      return;
    }
    setWinnerId(null);
    setMethod(null);
    setRound(null);
    // a bold pick on an untipped fight would double nothing - drop it
    if (isBold && eventId) {
      await supabase.from("bold_picks").delete().eq("event_id", eventId).eq("user_id", userId);
      window.dispatchEvent(
        new CustomEvent("bold-state-changed", { detail: { fightId: null } })
      );
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
    window.dispatchEvent(
      new CustomEvent("tip-state-changed", { detail: { fightId: fight.id, tipped: false } })
    );
  }

  const graded = initialPrediction?.points != null;
  const hit = graded && initialPrediction!.points! > 0;

  // Which third of the tip landed. Mirrors calculate_points: on a decision the
  // round point is for having left the round empty, and it is the actual
  // method that decides which rule applies.
  const winnerOk = graded && initialPrediction!.predicted_winner_id === fight.winner_fighter_id;
  const methodOutcome: "hit" | "miss" | undefined = graded
    ? winnerOk && initialPrediction!.predicted_method === fight.method
      ? "hit"
      : "miss"
    : undefined;
  const roundOutcome: "hit" | "miss" | undefined = graded
    ? winnerOk &&
      (fight.method === "DECISION"
        ? initialPrediction!.predicted_round == null
        : initialPrediction!.predicted_round === fight.result_round)
      ? "hit"
      : "miss"
    : undefined;

  const fighterA = fight.fighter_a;
  const fighterB = fight.fighter_b;

  const previousMeetingHint = previousMeeting
    ? (() => {
        const entry = previousMeeting.entry;
        const winner =
          entry.outcome === "win"
            ? fight.fighter_a.name
            : entry.outcome === "loss"
              ? entry.opponent_name
              : null;
        const how = describeHistoryResult(entry);
        return winner
          ? `${entry.event_label}: vyhrál ${winner} (${how})`
          : `${entry.event_label}: ${how}`;
      })()
    : null;
  return (
    <div className={cn("cut bg-surface", flash && "animate-tip-saved")}>
      <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
        <FightLabel fight={fight} rematch={Boolean(previousMeeting)} />

        {/* Graded: the points live here rather than in a full-width bar of
            their own. The jistotka badge is not repeated - the tag on the
            photo already says it. */}
        {graded ? (
          <span
            className={cn(
              "points-pop shrink-0 rounded-full border px-2.5 py-1 text-sm font-bold tabular-nums",
              hit
                ? "mat-success text-green-800 dark:text-green-300"
                : "mat-danger text-red-700 dark:text-red-300"
            )}
          >
            {pointsLabel(initialPrediction?.points, isBold)}
          </span>
        ) : effectiveLocked ? (
          isBold ? (
            voided ? (
              <span className="flex shrink-0 items-center gap-1 text-sm">
                <Star className="size-3" />
                Jistotka se nezapočítala
              </span>
            ) : (
              <span className="mat-accent flex shrink-0 items-center gap-1 px-2.5 py-1 text-sm font-semibold">
                <Star className="size-3" fill="currentColor" />
                Jistotka ×2
              </span>
            )
          ) : null
        ) : eventId && winnerId && !gated ? (
          <div className="relative flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={toggleBold}
              className={cn(
                "hit-area flex items-center gap-1 text-sm font-semibold transition-colors",
                isBold
                  ? "text-yellow-700 dark:text-accent"
                  : "text-neutral-500 hover:text-yellow-600 dark:text-neutral-300 dark:hover:text-accent"
              )}
            >
              <Star className="size-3.5" fill={isBold ? "currentColor" : "none"} />
              {isBold ? "Jistotka ×2" : "Dát jistotku"}
            </button>
            <button
              type="button"
              onClick={() => setBoldHelpOpen((v) => !v)}
              aria-label="Co je jistotka?"
              className="text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white"
            >
              <HelpCircle className="size-3.5" />
            </button>
            {boldHelpOpen && (
              <>
                <button
                  type="button"
                  aria-hidden
                  tabIndex={-1}
                  onClick={() => setBoldHelpOpen(false)}
                  className="fixed inset-0 z-10 cursor-default"
                />
                <div className="mat-panel absolute right-0 top-full z-20 mt-1.5 w-60 max-w-[calc(100vw-2rem)] rounded-xl border p-3 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                  <span className="font-semibold text-neutral-800 dark:text-neutral-100">Jistotka:</span>{" "}
                  jeden zápas na galavečer si můžeš označit hvězdičkou a body z něj se ti počítají
                  dvakrát. Dej ji tam, kde si nejvíc věříš.
                </div>
              </>
            )}
          </div>
        ) : null}
      </div>

      <FightMatchup
        fight={fight}
        revealIndex={revealIndex}
        // said once, on the first card - by the second one you know
        hint={!effectiveLocked && !winnerId && revealIndex === 0 ? (gated ? "Tipování se odemkne po zaplacení" : "Ťukni na svého favorita") : undefined}
        onPick={effectiveLocked ? undefined : selectWinner}
        highlight={winnerId ? [{ fighterId: winnerId, tone: "accent" }] : undefined}
      />

      <div className="flex flex-col gap-1.5 p-3">
        <div>
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(METHOD_LABELS) as Method[]).map((m) => (
              <Pill
                key={m}
                active={method === m}
                disabled={effectiveLocked}
                outcome={method === m ? methodOutcome : undefined}
                onClick={() => selectMethod(m)}
              >
                {METHOD_LABELS[m]}
              </Pill>
            ))}
          </div>
        </div>

        {/* The round block only appears once a method is picked. You cannot
            choose a round before a method anyway, and on an untipped card it
            was five pills of dead weight - which is most cards before lock.
            That space now belongs to the photos. */}
        {method === "DECISION" ? (
          <p
            className={cn(
              "text-sm",
              roundOutcome === "hit"
                ? "font-semibold text-green-800 dark:text-green-400"
                : roundOutcome === "miss"
                  ? "font-semibold text-red-700 dark:text-red-400"
                  : "text-neutral-600 dark:text-neutral-400"
            )}
          >
            Tip: zápas dojde do konce, na body.
          </p>
        ) : method ? (
          <div>
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${fight.rounds}, minmax(0, 1fr))` }}>
              {Array.from({ length: fight.rounds }, (_, i) => i + 1).map((r) => (
                <Pill
                  key={r}
                  active={round === r}
                  disabled={effectiveLocked}
                  outcome={round === r ? roundOutcome : undefined}
                  onClick={() => selectRound(r)}
                >
                  {r}. kolo
                </Pill>
              ))}
            </div>
          </div>
        ) : null}

        {!effectiveLocked && !gated && winnerId && (
          <button
            type="button"
            onClick={clearTip}
            className="hit-area flex items-center gap-1 self-start text-xs font-medium text-neutral-600 hover:text-red-600 dark:text-neutral-300"
          >
            <X className="size-3.5" />
            Smazat tip
          </button>
        )}
      </div>

      {consensus && (
        <PartySplit
          a={consensus.fighterANames}
          b={consensus.fighterBNames}
          pickedSide={winnerId === fighterA.id ? "a" : winnerId === fighterB.id ? "b" : null}
        />
      )}

      {/* everything we know, one tap away */}
      <div className="flex border-t border-line">
        {!(fighterA.is_tba && fighterB.is_tba) && (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={(e) => setDetailFrom(clickPoint(e))}
            className={DETAIL_BUTTON}
          >
            O zápase
          </button>
        )}
        {hasAnyStats(stats) && (
          <button
            type="button"
            aria-expanded={statsOpen}
            onClick={() => setStatsOpen(!statsOpen)}
            className={cn(DETAIL_BUTTON, statsOpen && "bg-raised")}
          >
            Statistiky
            <ChevronDown
              className={cn(
                "size-4 transition-transform duration-300 ease-out motion-reduce:transition-none",
                statsOpen && "rotate-180"
              )}
            />
          </button>
        )}
      </div>
      {hasAnyStats(stats) && (
        <Reveal open={statsOpen}>
          <FightStatsPanel fight={fight} stats={stats} />
        </Reveal>
      )}

      <div className="px-4 text-sm empty:hidden [&>*]:border-t [&>*]:border-line [&>*]:py-2.5 [&>*]:block [&>.flex]:flex">
        {error ? (
          <span className="text-red-600 dark:text-red-400">{error}</span>
        ) : voided && winnerId ? (
          <span className="text-neutral-600 dark:text-neutral-300">Zápas se nekoná, tip se nezapočítá.</span>
        ) : tipInProgress ? (
          <span className="flex items-center gap-1 font-medium text-yellow-700 dark:text-accent">
            <TriangleAlert className="size-3.5 shrink-0" />
            {method && method !== "DECISION" && round === null
              ? "Vyber ještě kolo, jinak se tip neuloží."
              : "Vyber ještě způsob ukončení, jinak se tip neuloží."}
          </span>
        ) : saving ? (
          <span className="text-neutral-600 dark:text-neutral-300">Ukládám…</span>
        ) : waiting ? (
          <span className="flex items-center gap-1 font-medium text-yellow-700 dark:text-accent">
            <CloudOff className="size-3.5 shrink-0" />
            Bez signálu, tip čeká v telefonu.
          </span>
        ) : saved ? (
          <span className="flex items-center gap-1 text-green-600 dark:text-green-400">
            <Check className="animate-tip-check size-3.5 shrink-0" strokeWidth={3} />
            Uloženo.
          </span>
        ) : savedAt && !effectiveLocked ? (
          <span className="text-neutral-600 dark:text-neutral-400">
            Tip uložen{" "}
            {shortDateTime(savedAt)}
          </span>
        ) : null}
      </div>

      {detailFrom && (
        <FightDetail
          fight={fight}
          history={history}
          meeting={previousMeetingHint}
          from={detailFrom}
          pickedId={winnerId}
          onPick={effectiveLocked ? undefined : selectWinner}
          onClose={closeDetail}
        />
      )}
    </div>
  );
}
