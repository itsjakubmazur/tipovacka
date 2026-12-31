"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type PollVote = { user_id: string; option_index: number };
export type ChatPoll = {
  id: string;
  question: string;
  options: string[];
  closed_at: string | null;
  chat_poll_votes: PollVote[];
};

/** The one poll pinned in the kecárna, if any, and what can be done to it.
 * Every action resolves to whether it went through. */
export function useChatPoll(userId: string) {
  const supabase = createClient();
  const [poll, setPoll] = useState<ChatPoll | null>(null);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const run = ++latest.current;
    const { data, error } = await supabase
      .from("chat_polls")
      .select("id, question, options, closed_at, chat_poll_votes(user_id, option_index)")
      .is("unpinned_at", null)
      .limit(1);
    // a failed or overtaken read leaves what is already on screen
    if (error || run !== latest.current) return;
    setPoll((data[0] as ChatPoll | undefined) ?? null);
  }, [supabase]);

  useEffect(() => {
    const channel = supabase
      .channel("chat-poll")
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_polls" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_poll_votes" }, refresh)
      .subscribe();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    const timer = setTimeout(refresh, 0);
    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [supabase, refresh]);

  async function vote(optionIndex: number): Promise<boolean> {
    if (!poll) return false;
    const before = poll;
    const mine = { user_id: userId, option_index: optionIndex };
    // a read already on its way does not know about this vote
    latest.current += 1;
    setPoll({ ...poll, chat_poll_votes: [...poll.chat_poll_votes.filter((v) => v.user_id !== userId), mine] });
    const { error } = await supabase
      .from("chat_poll_votes")
      .upsert({ poll_id: poll.id, ...mine }, { onConflict: "poll_id,user_id" });
    if (error) setPoll(before);
    await refresh();
    return !error;
  }

  async function update(values: { closed_at?: string | null; unpinned_at?: string }): Promise<boolean> {
    if (!poll) return false;
    const { error } = await supabase.from("chat_polls").update(values).eq("id", poll.id);
    await refresh();
    return !error;
  }

  async function create(question: string, options: string[]): Promise<boolean> {
    const { error } = await supabase.rpc("create_chat_poll", { p_question: question, p_options: options });
    if (!error) await refresh();
    return !error;
  }

  return {
    poll,
    vote,
    create,
    close: () => update({ closed_at: new Date().toISOString() }),
    reopen: () => update({ closed_at: null }),
    unpin: () => update({ unpinned_at: new Date().toISOString() }),
  };
}
