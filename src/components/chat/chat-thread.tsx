"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ChartBarBig, Film, Reply, Send, SmilePlus, Trash2, X } from "lucide-react";
import { BeltMark } from "@/components/belt/belt-art";
import { ChatComposer } from "@/components/chat/chat-composer";
import { PinnedPoll } from "@/components/chat/pinned-poll";
import { PollForm } from "@/components/chat/poll-form";
import { useChatPoll } from "@/components/chat/use-chat-poll";
import { useChat, type ChatData } from "@/components/chat/use-chat";
import { EmojiGlyph } from "@/components/events/emoji-glyph";
import { GifPicker, gifsEnabled } from "@/components/events/gif-picker";
import { markChatSeen, topicHref, type ChatMessage, type Reaction } from "@/lib/chat";
import { clockTime, shortDay } from "@/lib/format-date";
import { mentionedIds, splitMentions, type Member } from "@/lib/mentions";
import { cn } from "@/lib/utils";

/** emoji-mart's whole picker, loaded only once someone asks for it. */
const EmojiPickerSheet = dynamic(
  () => import("@/components/events/emoji-picker-sheet").then((m) => m.EmojiPickerSheet),
  { ssr: false }
);

const QUICK_EMOJI = ["👍", "❤️", "😂", "😮", "😢", "🔥"] as const;

const iconButton =
  "flex size-11 shrink-0 items-center justify-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent";

/** The party's one conversation: messages, and the line to write into.
 *
 * Fills whatever it is put in - the kecárna page, the rail of a gala on
 * desktop, or a sheet over the fight card on a phone. */
export function ChatThread({
  userId,
  isAdmin,
  beltHolderId,
  initial,
  className,
}: {
  userId: string;
  isAdmin: boolean;
  beltHolderId?: string | null;
  initial?: ChatData;
  className?: string;
}) {
  const chat = useChat(userId, initial);
  const { messages, members, queued } = chat;
  const pinned = useChatPoll(userId);
  const [pollFormOpen, setPollFormOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [pickerFor, setPickerFor] = useState<ChatMessage | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // stable: the dialog hands focus around whenever this changes
  const closePollForm = useCallback(() => setPollFormOpen(false), []);

  // on screen means read
  const newest = messages?.[0]?.createdAt;
  useEffect(() => {
    if (!newest) return;
    const mark = () => {
      if (document.visibilityState === "visible") markChatSeen(newest);
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [newest]);

  function send(body: string, gifUrl: string | null) {
    const message = { body, gifUrl, replyTo: replyTo?.id ?? null, mentions: mentionedIds(body, members) };
    setReplyTo(null);
    // column-reverse: zero is the bottom, where your message is about to land
    listRef.current?.scrollTo({ top: 0 });
    return chat.send(message);
  }

  return (
    <div className={cn("group/thread flex min-h-0 flex-1 flex-col", className)}>
      {pinned.poll && (
        <PinnedPoll
          key={pinned.poll.id}
          poll={pinned.poll}
          members={members}
          userId={userId}
          isAdmin={isAdmin}
          onVote={pinned.vote}
          onClose={pinned.close}
          onReopen={pinned.reopen}
          onUnpin={pinned.unpin}
        />
      )}
      <div
        ref={listRef}
        role="log"
        aria-label="Zprávy"
        className="flex min-h-[7rem] flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-4 py-3"
      >
        {queued.map((item) => (
          <div key={item.id} className="mt-2 flex flex-col items-end">
            <p className="row-me cut max-w-[82%] whitespace-pre-wrap break-words px-3.5 py-2 text-[15px] opacity-60 [--c:8px]">
              {item.gifUrl ? "GIF" : item.body}
            </p>
            <span className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">Čeká na signál</span>
          </div>
        ))}

        {messages === null &&
          (chat.failed ? (
            <div className="m-auto flex flex-col items-center gap-3 text-center">
              <p className="text-sm text-neutral-600 dark:text-neutral-400">Kecárna se nenačetla.</p>
              <button type="button" onClick={chat.refresh} className="mat-accent min-h-11 px-4 text-sm font-semibold">
                Zkusit znovu
              </button>
            </div>
          ) : (
            <p className="m-auto text-sm text-neutral-600 dark:text-neutral-400">Načítám zprávy…</p>
          ))}

        {messages?.length === 0 && queued.length === 0 && (
          <div className="m-auto text-center">
            <p className="display-type text-3xl leading-tight">Zatím ticho</p>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">Napiš první hlášku, uvidí ji celá parta.</p>
          </div>
        )}

        {messages?.map((message, i) => {
          const older = messages[i + 1];
          const day = shortDay(message.createdAt);
          const newDay = !older || shortDay(older.createdAt) !== day;
          return (
            <Fragment key={message.id}>
              {message.isSystem ? (
                <Topic message={message} />
              ) : (
                <Message
                  message={message}
                  members={members}
                  isOwn={message.userId === userId}
                  isBeltHolder={message.userId === beltHolderId}
                  userId={userId}
                  canDelete={message.userId === userId || isAdmin}
                  startsGroup={newDay || older.isSystem || older.userId !== message.userId}
                  open={openId === message.id}
                  onToggle={() => setOpenId(openId === message.id ? null : message.id)}
                  onReact={(emoji) => {
                    setOpenId(null);
                    void chat.react(message, emoji);
                  }}
                  onMoreEmoji={() => {
                    setOpenId(null);
                    setPickerFor(message);
                  }}
                  onReply={() => {
                    setOpenId(null);
                    setReplyTo(message);
                    inputRef.current?.focus();
                  }}
                  onDelete={() => {
                    setOpenId(null);
                    void chat.remove(message.id);
                  }}
                />
              )}
              {/* reversed column: what comes later here sits above */}
              {newDay && (
                <p className="mb-1 mt-5 text-center text-xs text-neutral-600 first:mt-0 dark:text-neutral-400">{day}</p>
              )}
            </Fragment>
          );
        })}

        {chat.hasOlder && (
          <button
            type="button"
            onClick={chat.loadOlder}
            className="mx-auto min-h-11 px-4 text-sm font-medium underline underline-offset-4"
          >
            Starší zprávy
          </button>
        )}
      </div>

      {replyTo && (
        <div className="flex shrink-0 items-center gap-2 bg-raised pl-4">
          <Reply className="size-4 shrink-0" />
          <p className="min-w-0 flex-1 truncate text-sm">
            <span className="font-semibold">{replyTo.nickname}</span> {replyTo.body || "GIF"}
          </p>
          <button type="button" onClick={() => setReplyTo(null)} aria-label="Zrušit odpověď" className={iconButton}>
            <X className="size-4" />
          </button>
        </div>
      )}

      <ChatComposer
        inputRef={inputRef}
        members={members.filter((m) => m.id !== userId)}
        onSend={(body) => send(body, null)}
        before={
          <>
            {gifsEnabled && (
              <button type="button" onClick={() => setGifOpen(true)} aria-label="Přidat GIF" className={iconButton}>
                <Film className="size-5" />
              </button>
            )}
            {isAdmin && (
              <button type="button" onClick={() => setPollFormOpen(true)} aria-label="Vytvořit anketu" className={iconButton}>
                <ChartBarBig className="size-5" />
              </button>
            )}
          </>
        }
        sendIcon={<Send className="size-5" />}
      />

      {pollFormOpen && (
        <PollForm
          replaces={pinned.poll !== null}
          onCreate={pinned.create}
          onClose={closePollForm}
        />
      )}

      {/* To <body>: on desktop the thread lives in a sticky rail, and a dialog
          inside that would paint under the neighbouring column. */}
      {pickerFor &&
        createPortal(
          <EmojiPickerSheet
            onSelect={(emoji) => {
              void chat.react(pickerFor, emoji);
              setPickerFor(null);
            }}
            onClose={() => setPickerFor(null)}
          />,
          document.body
        )}
      {gifOpen &&
        createPortal(
          <GifPicker
            onSelect={(url) => {
              setGifOpen(false);
              void send("", url);
            }}
            onClose={() => setGifOpen(false)}
          />,
          document.body
        )}
    </div>
  );
}

/** Something the app itself brought up: full width, set apart from people. */
function Topic({ message }: { message: ChatMessage }) {
  const href = topicHref(message);
  const className = "cut my-3 block shrink-0 bg-black px-4 py-3 text-[15px] leading-snug text-white [--c:12px] dark:bg-white dark:text-black";
  const time = <span className="mt-1 block text-xs text-neutral-300 dark:text-neutral-600">{clockTime(message.createdAt)}</span>;
  if (!href) return <p className={className}>{message.body}{time}</p>;
  return (
    <Link href={href} className={cn(className, "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent dark:focus-visible:ring-black")}>
      {message.body}
      {time}
    </Link>
  );
}

function Message({
  message,
  members,
  isOwn,
  isBeltHolder,
  userId,
  canDelete,
  startsGroup,
  open,
  onToggle,
  onReact,
  onMoreEmoji,
  onReply,
  onDelete,
}: {
  message: ChatMessage;
  members: Member[];
  isOwn: boolean;
  isBeltHolder: boolean;
  userId: string;
  canDelete: boolean;
  startsGroup: boolean;
  open: boolean;
  onToggle: () => void;
  onReact: (emoji: string) => void;
  onMoreEmoji: () => void;
  onReply: () => void;
  onDelete: () => void;
}) {
  const byEmoji = new Map<string, Reaction[]>();
  for (const reaction of message.reactions) {
    byEmoji.set(reaction.emoji, [...(byEmoji.get(reaction.emoji) ?? []), reaction]);
  }

  return (
    <div
      id={`zprava-${message.id}`}
      className={cn("flex shrink-0 flex-col", isOwn ? "items-end" : "items-start", startsGroup ? "mt-4" : "mt-1")}
    >
      {startsGroup && (
        <p className="mb-1 flex items-center gap-1.5 text-xs text-neutral-600 dark:text-neutral-400">
          {!isOwn && <span className="text-sm font-semibold text-foreground">{message.nickname}</span>}
          {!isOwn && isBeltHolder && <BeltMark />}
          {clockTime(message.createdAt)}
        </p>
      )}

      {message.replyTo && (
        <button
          type="button"
          onClick={() => document.getElementById(`zprava-${message.replyTo!.id}`)?.scrollIntoView({ block: "center" })}
          className="mb-0.5 flex max-w-[82%] items-center gap-1.5 py-1 text-left text-xs text-neutral-600 dark:text-neutral-400"
        >
          <Reply className="size-3.5 shrink-0" />
          <span className="truncate">
            {message.replyTo.nickname}: {message.replyTo.text}
          </span>
        </button>
      )}

      {/* The message is its own menu: tap it to react, reply or delete. */}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={cn(
          "cut max-w-[82%] select-text text-left text-[15px] leading-snug outline-none [--c:8px] focus-visible:ring-2 focus-visible:ring-inset",
          isOwn ? "row-me focus-visible:ring-black" : "bg-[var(--bubble,var(--raised))] focus-visible:ring-accent",
          !message.gifUrl && "whitespace-pre-wrap break-words px-3.5 py-2 [overflow-wrap:anywhere]"
        )}
      >
        {message.gifUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element -- animated remote GIF, next/image can't optimize it */
          <img src={message.gifUrl} alt="GIF" className="block h-auto max-h-64 w-auto max-w-full" />
        ) : (
          splitMentions(message.body, members).map((part, i) =>
            part.member ? (
              <strong key={i} className={cn("font-bold", part.member.id === userId && "bg-accent px-1 text-black")}>
                {part.text}
              </strong>
            ) : (
              part.text
            )
          )
        )}
      </button>

      {open && (
        <div className="mt-1 max-w-full bg-raised">
          <div className="flex">
            {QUICK_EMOJI.map((emoji) => (
              <button key={emoji} type="button" onClick={() => onReact(emoji)} aria-label={`Reagovat ${emoji}`} className={cn(iconButton, "max-[359px]:w-9")}>
                <EmojiGlyph native={emoji} size={22} />
              </button>
            ))}
            <button type="button" onClick={onMoreEmoji} aria-label="Víc emoji" className={cn(iconButton, "max-[359px]:w-9")}>
              <SmilePlus className="size-5" />
            </button>
          </div>
          <div className="flex text-sm font-medium">
            <button type="button" onClick={onReply} className="flex min-h-11 flex-1 items-center justify-center gap-2 px-3">
              <Reply className="size-4" /> Odpovědět
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={onDelete}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 px-3 text-red-700 dark:text-red-300"
              >
                <Trash2 className="size-4" /> Smazat
              </button>
            )}
          </div>
        </div>
      )}

      {byEmoji.size > 0 && (
        <div className={cn("mt-1 flex flex-wrap gap-1", isOwn && "justify-end")}>
          {[...byEmoji].map(([emoji, reactions]) => {
            const mine = reactions.some((r) => r.user_id === userId);
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => onReact(emoji)}
                aria-pressed={mine}
                aria-label={`${emoji} ${reactions.length}`}
                className={cn("flex min-h-8 items-center gap-1.5 px-2 text-xs font-semibold tabular-nums", mine ? "row-me" : "bg-raised")}
              >
                <EmojiGlyph native={emoji} size={15} />
                {reactions.length}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
