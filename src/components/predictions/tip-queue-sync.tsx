"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, Check, TriangleAlert } from "lucide-react";
import { sendFotnTip, sendTip } from "@/lib/persist-tip";
import { dequeueTip, isConnectionError, queuedTips, TIP_QUEUE_EVENT } from "@/lib/tip-queue";
import { cn } from "@/lib/utils";

type Notice = { tone: "waiting" | "sent" | "lost"; text: string };

function tipsWord(n: number) {
  return n === 1 ? "tip" : n <= 4 ? "tipy" : "tipů";
}

/** Sends the tips saved without signal as soon as there is some, and says out
 * loud what became of them. A tip the database refuses came back after the
 * lock: it cannot count, and pretending otherwise would be worse than the bad
 * news. */
export function TipQueueSync({ userId }: { userId: string }) {
  const router = useRouter();
  const [notice, setNotice] = useState<Notice | null>(null);
  const sending = useRef(false);

  useEffect(() => {
    let hide: ReturnType<typeof setTimeout> | undefined;
    const mine = () => queuedTips().filter((t) => t.userId === userId);

    function showWaiting() {
      const n = mine().length;
      if (n > 0) {
        clearTimeout(hide);
        setNotice({
          tone: "waiting",
          text: `Bez signálu. ${n} ${tipsWord(n)} ${n >= 2 && n <= 4 ? "čekají" : "čeká"} v telefonu, odešlu ${n === 1 ? "ho" : "je"} po připojení.`,
        });
      }
    }

    async function flush() {
      if (sending.current || document.visibilityState === "hidden") return;
      const waiting = mine();
      if (waiting.length === 0) return;
      sending.current = true;
      let sent = 0;
      let lost = 0;
      try {
        for (const tip of waiting) {
          const { error } =
            tip.kind === "tip"
              ? await sendTip({ ...tip, fightId: tip.key })
              : await sendFotnTip({ userId, eventId: tip.key, fightId: tip.fightId });
          if (isConnectionError(error)) break;
          dequeueTip(tip.kind, tip.key, userId, tip.queuedAt);
          if (error) lost += 1;
          else sent += 1;
        }
      } finally {
        sending.current = false;
      }
      if (sent + lost === 0) return showWaiting();
      setNotice(
        lost > 0
          ? { tone: "lost", text: `${lost} ${tipsWord(lost)} se nepodařilo uložit, tipování už bylo nejspíš zavřené.` }
          : { tone: "sent", text: `Signál je zpátky, ${sent} ${tipsWord(sent)} ${sent >= 2 && sent <= 4 ? "odeslány" : "odesláno"}.` }
      );
      clearTimeout(hide);
      hide = setTimeout(() => setNotice(null), lost > 0 ? 12_000 : 4_000);
      router.refresh();
    }

    void flush();
    // `online` alone is not enough: iOS often never fires it after a wake-up
    const retry = setInterval(flush, 20_000);
    window.addEventListener("online", flush);
    window.addEventListener(TIP_QUEUE_EVENT, showWaiting);
    document.addEventListener("visibilitychange", flush);
    return () => {
      clearInterval(retry);
      clearTimeout(hide);
      window.removeEventListener("online", flush);
      window.removeEventListener(TIP_QUEUE_EVENT, showWaiting);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [userId, router]);

  if (!notice) return null;
  const Icon = notice.tone === "waiting" ? CloudOff : notice.tone === "sent" ? Check : TriangleAlert;
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4rem)] z-50 flex justify-center px-4"
    >
      <p
        className={cn(
          "mat-panel animate-row-in flex max-w-md items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium",
          notice.tone === "lost" && "text-red-700 dark:text-red-300"
        )}
      >
        <Icon className="size-4 shrink-0" />
        {notice.text}
      </p>
    </div>
  );
}
