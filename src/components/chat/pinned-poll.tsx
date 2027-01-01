"use client";

import { useId, useState } from "react";
import { Check, ChevronDown, Pin } from "lucide-react";
import type { ChatPoll } from "@/components/chat/use-chat-poll";
import { NO_NICKNAME } from "@/lib/chat";
import type { Member } from "@/lib/mentions";
import { cn } from "@/lib/utils";
import { pluralCz } from "@/lib/wrapped-scenes";

/** The poll above the messages. It stays put while people write, so it must not
 * eat the conversation: once you have voted it opens as a single line, and on
 * a phone it folds away while you type. */
export function PinnedPoll({
  poll,
  members,
  userId,
  isAdmin,
  onVote,
  onClose,
  onReopen,
  onUnpin,
}: {
  poll: ChatPoll;
  members: Member[];
  userId: string;
  isAdmin: boolean;
  onVote: (optionIndex: number) => Promise<boolean>;
  onClose: () => Promise<boolean>;
  onReopen: () => Promise<boolean>;
  onUnpin: () => Promise<boolean>;
}) {
  const votes = poll.chat_poll_votes;
  const mine = votes.find((v) => v.user_id === userId)?.option_index;
  const closed = poll.closed_at !== null;
  const total = votes.length;
  const [open, setOpen] = useState(!closed && mine === undefined);
  const [showNames, setShowNames] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const bodyId = useId();
  // short answers share a row: half the height, the same type size
  const sideBySide = !showNames && poll.options.every((option) => option.length <= 16);

  async function run(action: Promise<boolean>) {
    setBusy(true);
    setFailed(false);
    const ok = await action;
    setBusy(false);
    setFailed(!ok);
  }

  const namesFor = (option: number) =>
    votes
      .filter((v) => v.option_index === option)
      .map((v) => members.find((m) => m.id === v.user_id)?.nickname ?? NO_NICKNAME)
      .sort((a, b) => a.localeCompare(b, "cs"))
      .join(", ");

  const status = [
    closed ? "Hlasování skončilo" : mine === undefined ? "Ještě nemáš hlas" : `Tvůj hlas: ${poll.options[mine]}`,
    `${total} ${pluralCz(total, "hlas", "hlasy", "hlasů")}`,
  ].join(" · ");
  const textButton = "min-h-11 px-3 text-sm font-medium underline underline-offset-4 disabled:opacity-50";

  return (
    <section aria-label="Připnutá anketa" className="flex min-h-14 flex-col border-y border-line bg-surface">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex min-h-14 w-full shrink-0 items-center gap-3 px-4 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      >
        <Pin className="size-4 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className={cn("block text-[15px] font-semibold leading-snug [overflow-wrap:anywhere]", !open && "truncate")}>
            {poll.question}
          </span>
          <span className="block truncate text-xs text-neutral-600 dark:text-neutral-400">{status}</span>
        </span>
        <ChevronDown
          className={cn("size-5 shrink-0 transition-transform motion-reduce:transition-none", open && "rotate-180")}
        />
      </button>

      {/* gives way before the messages and the line below them do */}
      <div id={bodyId} className={cn(open ? "flex min-h-0 flex-col" : "hidden", "max-lg:group-has-[[data-composer]:focus]/thread:hidden")}>
        <div
          className={cn(
            "grid max-h-[34dvh] min-h-0 gap-1.5 overflow-y-auto overscroll-contain px-4 pb-3",
            sideBySide && "grid-cols-2"
          )}
        >
          {poll.options.map((option, i) => {
            const count = votes.filter((v) => v.option_index === i).length;
            const chosen = mine === i;
            return (
              <div key={i}>
                <button
                  type="button"
                  disabled={closed || busy}
                  aria-pressed={chosen}
                  aria-label={`${option}, ${count} ${pluralCz(count, "hlas", "hlasy", "hlasů")}`}
                  onClick={() => !chosen && run(onVote(i))}
                  className={cn(
                    "cut relative flex min-h-11 w-full items-center gap-2 overflow-hidden bg-raised px-3 py-1.5 text-left text-sm leading-tight outline-none [--c:8px] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                    chosen ? "font-semibold" : "font-medium"
                  )}
                >
                  {/* the share, as the row's own fill; the count says it in words */}
                  <span
                    aria-hidden
                    className={cn(
                      "absolute inset-y-0 left-0 transition-[width] duration-500 ease-out motion-reduce:transition-none",
                      chosen ? "bg-accent/45 dark:bg-accent/30" : "bg-black/10 dark:bg-white/10"
                    )}
                    style={{ width: total > 0 ? `${(count / total) * 100}%` : 0 }}
                  />
                  <span className="relative min-w-0 flex-1 [overflow-wrap:anywhere]">{option}</span>
                  {chosen && <Check className="relative size-4 shrink-0" />}
                  <span className="relative shrink-0 tabular-nums">{count}</span>
                </button>
                {showNames && count > 0 && (
                  <p className="px-3 pb-1.5 pt-1 text-sm text-neutral-600 [overflow-wrap:anywhere] dark:text-neutral-300">
                    {namesFor(i)}
                  </p>
                )}
              </div>
            );
          })}
        </div>
        {failed && (
          <p role="alert" className="shrink-0 px-4 pb-2 text-sm text-red-700 dark:text-red-300">
            Neuložilo se to, zkus to znovu.
          </p>
        )}
        {(total > 0 || isAdmin) && (
          <div className="flex shrink-0 flex-wrap px-1 pb-1">
            {total > 0 && (
              <button
                type="button"
                aria-expanded={showNames}
                onClick={() => setShowNames(!showNames)}
                className={textButton}
              >
                {showNames ? "Skrýt jména" : "Kdo jak hlasoval"}
              </button>
            )}
            {isAdmin && !closed && (
              <button type="button" disabled={busy} onClick={() => run(onClose())} className={textButton}>
                Ukončit hlasování
              </button>
            )}
            {isAdmin && closed && (
              <>
                <button type="button" disabled={busy} onClick={() => run(onUnpin())} className={textButton}>
                  Odepnout
                </button>
                <button type="button" disabled={busy} onClick={() => run(onReopen())} className={textButton}>
                  Znovu otevřít
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
