"use client";

import { useCallback, useEffect, useState } from "react";
import { ScratchCover } from "@/components/duels/scratch-cover";
import { Reveal } from "@/components/ui/reveal";
import { rivalTipsKey, RIVAL_TIPS_EVENT } from "@/lib/rival-tips";

export type RivalTip = {
  fightId: string;
  /** the two surnames, for the list */
  fight: string;
  winner: string;
  /** "KO/TKO, 2. kolo" */
  how: string;
  bold: boolean;
  /** your own pick in the same fight; null when you have none */
  same: boolean | null;
};

/** What your opponent tipped, under a cover to rub off. The main event is the
 * prize; once it is out the rest of his card unfolds below. */
export function RivalTips({ eventId, nick, tips }: { eventId: string; nick: string; tips: RivalTip[] }) {
  const [cleared, setCleared] = useState(false);
  const [top, ...rest] = tips;

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- whether it was rubbed off is only known in the browser
      if (localStorage.getItem(rivalTipsKey(eventId))) setCleared(true);
    } catch {
      // no storage: it is simply covered again next time
    }
  }, [eventId]);

  const clear = useCallback(() => {
    setCleared(true);
    try {
      localStorage.setItem(rivalTipsKey(eventId), "1");
    } catch {
      // see above
    }
    window.dispatchEvent(new Event(RIVAL_TIPS_EVENT));
  }, [eventId]);

  return (
    <div className="border-t border-line">
      <div className="flex min-h-12 items-center justify-between gap-3 px-4">
        <h3 className="min-w-0 truncate text-sm font-semibold">Co tipl {nick}</h3>
        {!cleared && (
          <button
            type="button"
            onClick={clear}
            className="hit-area shrink-0 text-sm font-medium underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-foreground"
          >
            Ukázat rovnou
          </button>
        )}
      </div>
      <ScratchCover cleared={cleared} onCleared={clear}>
        <div className="flex min-h-40 flex-col items-center justify-center bg-raised px-4 py-4 text-center">
          <p className="text-sm text-neutral-600 dark:text-neutral-300">{top.fight}</p>
          <p className="display-type max-w-full truncate text-5xl leading-[1.28]">{top.winner}</p>
          <p className="text-sm font-semibold">
            {top.how}
            {top.bold && ", jistotka ×2"}
          </p>
          <Match tip={top} />
        </div>
      </ScratchCover>
      {rest.length > 0 && (
        <Reveal open={cleared}>
          <ul>
            {rest.map((tip) => (
              <li key={tip.fightId} className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-sm">
                <span className="min-w-0">
                  <span className="block truncate text-xs text-neutral-600 dark:text-neutral-400">{tip.fight}</span>
                  <strong>{tip.winner}</strong>, {tip.how}
                  {tip.bold && <strong>, jistotka ×2</strong>}
                </span>
                <span className="shrink-0">
                  <Match tip={tip} />
                </span>
              </li>
            ))}
          </ul>
        </Reveal>
      )}
    </div>
  );
}

function Match({ tip }: { tip: RivalTip }) {
  if (tip.same === null) return null;
  return (
    <span className="text-xs text-neutral-600 dark:text-neutral-300">{tip.same ? "stejně jako ty" : "proti tobě"}</span>
  );
}
