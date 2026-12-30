import type { Method } from "@/lib/types";

/** Tips made while the phone had no signal.
 *
 * Same idea as the kecárna queue (see comment-queue.ts), with one difference:
 * a tip replaces the previous one, so there is at most one entry per fight and
 * the last choice wins. */

export type QueuedTip = { userId: string; queuedAt: string } & (
  | { kind: "tip"; key: string; winnerId: string; method: Method; round: number | null }
  | { kind: "fotn"; key: string; fightId: string }
);

const KEY = "tip-queue";
export const TIP_QUEUE_EVENT = "tip-queue-changed";

export function queuedTips(): QueuedTip[] {
  if (typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as QueuedTip[];
  } catch {
    return [];
  }
}

/** False when the phone will not store it - then the tip is not safe anywhere
 * and the caller has to say so. */
function write(items: QueuedTip[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(TIP_QUEUE_EVENT));
  return true;
}

const same = (a: QueuedTip, kind: QueuedTip["kind"], key: string, userId: string) =>
  a.kind === kind && a.key === key && a.userId === userId;

export function enqueueTip(tip: QueuedTip): boolean {
  return write([...queuedTips().filter((t) => !same(t, tip.kind, tip.key, tip.userId)), tip]);
}

export function queuedTip(kind: QueuedTip["kind"], key: string, userId: string): QueuedTip | null {
  return queuedTips().find((t) => same(t, kind, key, userId)) ?? null;
}

/** Pass `queuedAt` to drop only that exact entry: a newer choice made while
 * the old one was being sent must stay. */
export function dequeueTip(kind: QueuedTip["kind"], key: string, userId: string, queuedAt?: string) {
  const items = queuedTips();
  const rest = items.filter(
    (t) => !same(t, kind, key, userId) || (queuedAt !== undefined && t.queuedAt !== queuedAt)
  );
  if (rest.length !== items.length) write(rest);
}

/** Did the request never arrive, as opposed to being refused? A refusal (the
 * gala is locked) carries a Postgres code; a dead connection carries none. */
export function isConnectionError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code) return false;
  return /fetch|network|load failed|connection|timed? ?out/i.test(error.message ?? "");
}
