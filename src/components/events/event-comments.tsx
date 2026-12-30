"use client";

import { useEffect, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { ChatThread } from "@/components/chat/chat-thread";
import { LiveFightPoll } from "@/components/events/live-fight-poll";
import { PAYOUT_CARD_ID } from "@/lib/startovne";
import { useBubbleBlocked } from "@/lib/use-bubble-blocked";
import { useChatUnread } from "@/lib/use-chat-unread";
import { useKeyboardInset } from "@/lib/use-keyboard-inset";
import { useMediaQuery } from "@/lib/use-media-query";
import { useScrolledDown } from "@/lib/use-scrolled-down";
import { cn } from "@/lib/utils";

/** The shared kecárna within reach of the fight card.
 *
 * On phones it's a floating bubble (bottom-left, opposite the
 * jump-to-untipped button) opening a slide-up sheet, so nobody has to leave
 * the card to talk about it. From 1024 px up there's room in the event
 * sidebar, so the same thread is docked there for good. During the gala it
 * carries the poll on the current fight. */
export function EventComments({
  eventId,
  userId,
  isAdmin,
  livePoll,
  beltHolderId,
}: {
  eventId: string;
  userId: string;
  isAdmin: boolean;
  beltHolderId?: string | null;
  livePoll?: {
    fightId: string;
    fighterAId: string;
    fighterAName: string;
    fighterBId: string;
    fighterBName: string;
  } | null;
}) {
  const [open, setOpen] = useState(false);
  const docked = useMediaQuery("(min-width: 1024px)");
  const scrolledDown = useScrolledDown();
  const overPayment = useBubbleBlocked(PAYOUT_CARD_ID);
  const hidden = scrolledDown || overPayment;
  const unread = useChatUnread(userId);
  const sheetOpen = open && !docked;
  // Lifts the sheet above the on-screen keyboard instead of letting the
  // keyboard cover it.
  const keyboardInset = useKeyboardInset(sheetOpen);

  // While the sheet is open, freeze the page behind it - otherwise dragging on
  // its non-scrollable parts (header, poll) scrolls the event page instead.
  useEffect(() => {
    if (!sheetOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [sheetOpen]);

  const poll = livePoll && (
    <div className="shrink-0">
      <LiveFightPoll eventId={eventId} userId={userId} fight={livePoll} />
    </div>
  );
  const thread = <ChatThread userId={userId} isAdmin={isAdmin} beltHolderId={beltHolderId} />;

  if (docked) {
    return (
      <section className="mat-surface flex min-h-[21rem] flex-1 flex-col overflow-hidden border">
        <h2 className="display-type shrink-0 px-4 pt-3 text-2xl leading-tight">Kecárna</h2>
        {poll}
        {thread}
      </section>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={unread > 0 ? `Otevřít kecárnu, nové zprávy: ${unread}` : "Otevřít kecárnu"}
        // Icon only: with the word spelled out it was wide enough to cover
        // text on whatever card was at the bottom of the screen. Steps aside on
        // the way down and comes back the moment you reach up, and never sits
        // on the payment QR; while it is out it must be neither tappable nor read out.
        aria-hidden={hidden}
        tabIndex={hidden ? -1 : undefined}
        className={cn(
          "fixed bottom-24 left-4 z-30 flex size-12 items-center justify-center bg-black text-white [corner-shape:bevel] rounded-xl duration-300 ease-out active:scale-95 md:bottom-6 dark:bg-white dark:text-black",
          "transition-[opacity,transform] motion-reduce:transition-none",
          hidden
            ? "pointer-events-none translate-y-3 scale-90 opacity-0"
            : "pointer-events-auto translate-y-0 scale-100 opacity-100"
        )}
      >
        <MessageCircle className="size-5" />
        {unread > 0 && (
          <span className="mat-accent absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full px-1 text-xs font-bold">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/60"
      style={{ paddingBottom: keyboardInset }}
      onClick={() => setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Kecárna"
        onClick={(e) => e.stopPropagation()}
        style={{ height: keyboardInset > 0 ? "100%" : "82dvh" }}
        className={cn(
          "mat-panel animate-sheet-up flex flex-col overflow-hidden border-t",
          // with the keyboard up the home indicator is behind it
          keyboardInset === 0 && "[--composer-bottom:env(safe-area-inset-bottom)]"
        )}
      >
        <div className="flex shrink-0 items-center justify-between pl-4 pr-1 pt-1">
          <h2 className="display-type text-2xl leading-tight">Kecárna</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Zavřít"
            className="flex size-11 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
          >
            <X className="size-5" />
          </button>
        </div>
        {poll}
        {thread}
      </div>
    </div>
  );
}
