import type { SupabaseClient } from "@supabase/supabase-js";

export type Reaction = { id: string; user_id: string; emoji: string };

export type ChatMessage = {
  id: string;
  /** null for what the app itself says */
  userId: string | null;
  /** the gala it was written at, if any */
  eventId: string | null;
  nickname: string;
  body: string;
  gifUrl: string | null;
  createdAt: string;
  isSystem: boolean;
  topicKey: string | null;
  replyTo: Quote | null;
  reactions: Reaction[];
};

export type Quote = { id: string; nickname: string; text: string };

export const CHAT_PAGE = 60;
export const NO_NICKNAME = "Bez přezdívky";

type Row = {
  id: string;
  user_id: string | null;
  event_id: string | null;
  body: string;
  gif_url: string | null;
  created_at: string;
  is_system: boolean;
  topic_key: string | null;
  reply_to: string | null;
  profiles: { nickname: string | null } | null;
  event_comment_reactions: Reaction[] | null;
};

type QuotedRow = Pick<Row, "id" | "body" | "gif_url" | "profiles">;

const quote = (row: QuotedRow): Quote => ({
  id: row.id,
  nickname: row.profiles?.nickname ?? NO_NICKNAME,
  text: row.body || (row.gif_url ? "GIF" : ""),
});

/** The newest messages of the one shared thread, newest first. Null when the
 * read failed, so the caller can keep what it already shows. */
export async function loadChat(supabase: SupabaseClient, limit = CHAT_PAGE): Promise<ChatMessage[] | null> {
  const { data, error } = await supabase
    .from("event_comments")
    .select(
      "id, user_id, event_id, body, gif_url, created_at, is_system, topic_key, reply_to, profiles(nickname), event_comment_reactions(id, user_id, emoji)"
    )
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data) return null;

  const rows = data as unknown as Row[];
  const quotes = new Map(rows.map((row) => [row.id, quote(row)]));
  // replies to something older than this page
  const missing = [...new Set(rows.flatMap((r) => (r.reply_to && !quotes.has(r.reply_to) ? [r.reply_to] : [])))];
  if (missing.length > 0) {
    const { data: older } = await supabase
      .from("event_comments")
      .select("id, body, gif_url, profiles(nickname)")
      .in("id", missing);
    for (const row of (older ?? []) as unknown as QuotedRow[]) quotes.set(row.id, quote(row));
  }

  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    nickname: row.profiles?.nickname ?? NO_NICKNAME,
    body: row.body,
    gifUrl: row.gif_url,
    createdAt: row.created_at,
    isSystem: row.is_system,
    topicKey: row.topic_key ?? null,
    replyTo: row.reply_to ? quotes.get(row.reply_to) ?? null : null,
    reactions: row.event_comment_reactions ?? [],
  }));
}

/** Where a message from the app leads. */
export function topicHref(message: Pick<ChatMessage, "topicKey" | "eventId">): string | null {
  if (message.topicKey?.startsWith("duels:")) return "/leaderboard?view=duels";
  if (message.topicKey?.startsWith("belt:")) return "/leaderboard?view=history";
  return message.eventId ? `/events/${message.eventId}` : null;
}

const SEEN_KEY = "kecarna-seen";
export const CHAT_SEEN_EVENT = "kecarna-seen-changed";
const WEEK = 7 * 86_400_000;

/** Never further back than a week: someone returning after a summer should not
 * be told about three hundred messages. */
export function chatSeenAt(): string {
  const floor = new Date(Date.now() - WEEK).toISOString();
  try {
    const seen = localStorage.getItem(SEEN_KEY);
    return seen && seen > floor ? seen : floor;
  } catch {
    return floor;
  }
}

/** Marked by the newest message on screen, not by the phone's clock, which can
 * be minutes off. */
export function markChatSeen(newest: string) {
  const at = new Date(newest).toISOString();
  try {
    if (at <= (localStorage.getItem(SEEN_KEY) ?? "")) return;
    localStorage.setItem(SEEN_KEY, at);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(CHAT_SEEN_EVENT));
}
