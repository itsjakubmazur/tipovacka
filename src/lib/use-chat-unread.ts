"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { CHAT_SEEN_EVENT, chatSeenAt } from "@/lib/chat";

// One count for the whole app: the bottom bar, the desktop bar and the bubble
// on a gala all show it, and must not each hold their own subscription.
let count = 0;
let channel: RealtimeChannel | null = null;
let stop = () => {};
const listeners = new Set<() => void>();

function start(userId: string) {
  const supabase = createClient();
  let latest = 0;
  async function refresh() {
    const run = ++latest;
    const { count: unread, error } = await supabase
      .from("event_comments")
      .select("id", { count: "exact", head: true })
      .gt("created_at", chatSeenAt())
      .or(`user_id.is.null,user_id.neq.${userId}`);
    if (error || run !== latest || unread === null || unread === count) return;
    count = unread;
    listeners.forEach((notify) => notify());
  }
  // a phone waking the app up has missed whatever arrived meanwhile
  const onVisible = () => {
    if (document.visibilityState === "visible") void refresh();
  };
  channel = supabase
    .channel("chat-unread")
    .on("postgres_changes", { event: "*", schema: "public", table: "event_comments" }, refresh)
    .subscribe();
  window.addEventListener(CHAT_SEEN_EVENT, refresh);
  document.addEventListener("visibilitychange", onVisible);
  void refresh();
  stop = () => {
    latest += 1;
    if (channel) void supabase.removeChannel(channel);
    channel = null;
    window.removeEventListener(CHAT_SEEN_EVENT, refresh);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** How many messages in the kecárna this device has not shown yet. */
export function useChatUnread(userId: string): number {
  const subscribe = useCallback(
    (notify: () => void) => {
      if (listeners.size === 0) start(userId);
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
        if (listeners.size === 0) stop();
      };
    },
    [userId]
  );
  return useSyncExternalStore(subscribe, () => count, () => 0);
}
