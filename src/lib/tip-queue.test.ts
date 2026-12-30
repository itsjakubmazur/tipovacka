import { beforeEach, describe, expect, it, vi } from "vitest";
import { dequeueTip, enqueueTip, isConnectionError, queuedTip, queuedTips, type QueuedTip } from "./tip-queue";

const tip = (queuedAt: string, winnerId = "a"): QueuedTip => ({
  kind: "tip", key: "fight", userId: "me", winnerId, method: "DECISION", round: null, queuedAt,
});

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  });
  vi.stubGlobal("window", { dispatchEvent: () => true });
});

describe("tip queue", () => {
  it("keeps only the last choice for a fight, per person", () => {
    enqueueTip(tip("1", "a"));
    enqueueTip(tip("2", "b"));
    enqueueTip({ ...tip("3"), userId: "someone" });
    expect(queuedTips()).toHaveLength(2);
    expect(queuedTip("tip", "fight", "me")).toMatchObject({ winnerId: "b" });
  });

  it("does not drop a newer choice when the older one finishes sending", () => {
    enqueueTip(tip("2"));
    dequeueTip("tip", "fight", "me", "1");
    expect(queuedTips()).toHaveLength(1);
    dequeueTip("tip", "fight", "me", "2");
    expect(queuedTips()).toHaveLength(0);
  });

  it("reports a phone that refuses to store anything", () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("full"); } });
    expect(enqueueTip(tip("1"))).toBe(false);
  });

  it("tells a dead connection from a refusal", () => {
    expect(isConnectionError({ code: "", message: "TypeError: Failed to fetch" })).toBe(true);
    expect(isConnectionError({ message: "TypeError: Load failed" })).toBe(true);
    expect(isConnectionError({ code: "42501", message: "new row violates row-level security policy" })).toBe(false);
    expect(isConnectionError(null)).toBe(false);
  });
});
