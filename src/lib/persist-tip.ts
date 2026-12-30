import { createClient } from "@/lib/supabase/client";
import { dequeueTip, enqueueTip, isConnectionError } from "@/lib/tip-queue";
import type { Method } from "@/lib/types";

/** Do not send unspecified columns as null. PostgREST would otherwise try to
 * write `points` (and wipe a graded row on upsert). The database also no
 * longer GRANTs client writes to that column. */
const UPSERT_WITHOUT_NULLS = { defaultToNull: false } as const;

export type SaveResult = {
  error: { message: string; code?: string } | null;
  /** no signal: the tip is safe in the phone and goes out once it is back */
  queued: boolean;
};

export type TipInput = {
  userId: string;
  fightId: string;
  winnerId: string;
  method: Method;
  round: number | null;
};
export type FotnInput = { userId: string; eventId: string; fightId: string };

/** The bare writes, without the offline queue. Only the queue itself should
 * need these. */
export async function sendTip(input: TipInput) {
  return createClient().from("predictions").upsert(
    {
      user_id: input.userId,
      fight_id: input.fightId,
      predicted_winner_id: input.winnerId,
      predicted_method: input.method,
      predicted_round: input.method === "DECISION" ? null : input.round,
    },
    { onConflict: "user_id,fight_id", ...UPSERT_WITHOUT_NULLS }
  );
}

export async function sendFotnTip(input: FotnInput) {
  return createClient().from("bonus_predictions").upsert(
    {
      user_id: input.userId,
      event_id: input.eventId,
      predicted_fotn_fight_id: input.fightId,
    },
    { onConflict: "user_id,event_id", ...UPSERT_WITHOUT_NULLS }
  );
}

/** The small knock that says it is in. Android only - iOS has no such API. */
function knock() {
  if (typeof navigator !== "undefined") navigator.vibrate?.(12);
}

/** Single write path for a fight tip. The card and the fast-tip overlay
 * used to duplicate this upsert; keeping it here means neither can start
 * sending `points`. */
export async function persistTip(input: TipInput): Promise<SaveResult> {
  const { error } = await sendTip(input);
  if (isConnectionError(error)) {
    const { userId, fightId, winnerId, method, round } = input;
    const queued = enqueueTip({
      kind: "tip", key: fightId, userId, winnerId, method, round, queuedAt: new Date().toISOString(),
    });
    if (queued) knock();
    return { error: queued ? null : error, queued };
  }
  if (!error) {
    dequeueTip("tip", input.fightId, input.userId);
    knock();
  }
  return { error, queued: false };
}

export async function persistFotnTip(input: FotnInput): Promise<SaveResult> {
  const { error } = await sendFotnTip(input);
  if (isConnectionError(error)) {
    const queued = enqueueTip({
      kind: "fotn", key: input.eventId, userId: input.userId, fightId: input.fightId, queuedAt: new Date().toISOString(),
    });
    if (queued) knock();
    return { error: queued ? null : error, queued };
  }
  if (!error) {
    dequeueTip("fotn", input.eventId, input.userId);
    knock();
  }
  return { error, queued: false };
}
