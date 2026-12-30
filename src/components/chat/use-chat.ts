"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CHAT_PAGE, loadChat, type ChatMessage } from "@/lib/chat";
import { dequeue, enqueue, queuedComments, type OutgoingMessage, type QueuedComment } from "@/lib/comment-queue";
import type { Member } from "@/lib/mentions";

export type ChatData = { messages: ChatMessage[]; members: Member[] };

/** The shared thread: what is in it, and everything you can do to it. */
export function useChat(userId: string, initial?: ChatData) {
  // memoized singleton, so calling it in render is stable
  const supabase = createClient();
  const [messages, setMessages] = useState(initial?.messages ?? null);
  const [members, setMembers] = useState<Member[]>(initial?.members ?? []);
  const [failed, setFailed] = useState(false);
  // typed with no signal - kept locally and sent when it's back
  const [queued, setQueued] = useState<QueuedComment[]>([]);
  const limit = useRef(CHAT_PAGE);
  const latest = useRef(0);
  const flushing = useRef(false);

  const refresh = useCallback(async () => {
    const run = ++latest.current;
    const loaded = await loadChat(supabase, limit.current);
    // a slower, older answer must not overwrite a newer one
    if (run !== latest.current) return;
    setFailed(loaded === null);
    if (loaded) setMessages(loaded);
  }, [supabase]);

  const insert = useCallback(
    async (message: OutgoingMessage): Promise<boolean> => {
      const row = { user_id: userId, body: message.body, gif_url: message.gifUrl, mentions: message.mentions };
      const { error } = await supabase.from("event_comments").insert({ ...row, reply_to: message.replyTo });
      if (!error) return true;
      // the message it answers has been deleted meanwhile; what you wrote still counts
      if (error.code !== "23503" || !message.replyTo) return false;
      return !(await supabase.from("event_comments").insert(row)).error;
    },
    [supabase, userId]
  );

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    const pending = queuedComments();
    for (const item of pending) {
      // still no connection - leave the rest for the next attempt
      if (!(await insert(item))) break;
      dequeue(item.id);
    }
    flushing.current = false;
    setQueued(queuedComments());
    if (pending.length > 0) await refresh();
  }, [insert, refresh]);

  useEffect(() => {
    const channel = supabase
      .channel("chat-thread")
      .on("postgres_changes", { event: "*", schema: "public", table: "event_comments" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "event_comment_reactions" }, refresh)
      .subscribe();
    // iOS cuts the socket of an app in the background
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", flush);
    const timer = setTimeout(() => {
      void refresh();
      void flush();
      void supabase
        .from("profiles")
        .select("id, nickname")
        .not("nickname", "is", null)
        .order("nickname")
        .then(({ data }) => {
          if (data) setMembers(data as Member[]);
        });
    }, 0);
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", flush);
    };
  }, [supabase, refresh, flush]);

  /** Sends, or parks the message in the phone: from the writer's point of view
   * it is away either way. */
  async function send(message: OutgoingMessage) {
    if (await insert(message)) return refresh();
    const item = enqueue(message);
    setQueued((items) => [...items, item]);
  }

  async function remove(id: string) {
    await supabase.from("event_comments").delete().eq("id", id);
    await refresh();
  }

  async function react(message: ChatMessage, emoji: string) {
    const mine = message.reactions.find((r) => r.user_id === userId && r.emoji === emoji);
    if (mine) await supabase.from("event_comment_reactions").delete().eq("id", mine.id);
    else await supabase.from("event_comment_reactions").insert({ comment_id: message.id, user_id: userId, emoji });
    await refresh();
  }

  async function loadOlder() {
    limit.current += CHAT_PAGE;
    await refresh();
  }

  // a full page means there is probably more behind it
  const hasOlder = messages !== null && messages.length > 0 && messages.length % CHAT_PAGE === 0;

  return { messages, members, queued, failed, hasOlder, send, remove, react, refresh, loadOlder };
}
