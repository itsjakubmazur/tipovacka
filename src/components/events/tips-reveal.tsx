"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Reveal } from "@/components/ui/reveal";
import { rivalTipsKey, RIVAL_TIPS_EVENT } from "@/lib/rival-tips";
import { cn } from "@/lib/utils";

export type RevealedFight = {
  id: string;
  a: string;
  b: string;
  forA: { nickname: string; bold: boolean }[];
  forB: { nickname: string; bold: boolean }[];
};

function Names({ people, right }: { people: RevealedFight["forA"]; right?: boolean }) {
  return (
    <p className={cn("min-w-0 flex-1 text-sm text-pretty text-neutral-600 dark:text-neutral-300", right && "text-right")}>
      {people.map((p, i) => (
        <span key={p.nickname}>
          <span className={cn(p.bold && "font-semibold text-foreground")}>
            {p.nickname}
            {p.bold && " ×2"}
          </span>
          {i < people.length - 1 && ", "}
        </span>
      ))}
    </p>
  );
}

/** The lock moment: tips are secret until the deadline, and then the whole
 * party's turn over at once, fight by fight, main event last. Opens and plays
 * by itself the first time a phone sees it; afterwards it waits closed. */
export function TipsReveal({
  eventId,
  fights,
  afterRival = false,
}: {
  eventId: string;
  fights: RevealedFight[];
  /** there is an opponent's card to rub off first - opening by itself before
   * that would give it away */
  afterRival?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const key = `tips-revealed:${eventId}`;
    function play() {
      try {
        if (localStorage.getItem(key)) return;
        if (afterRival && !localStorage.getItem(rivalTipsKey(eventId))) return;
        localStorage.setItem(key, "1");
      } catch {
        return;
      }
      setPlaying(true);
      setOpen(true);
    }
    play();
    window.addEventListener(RIVAL_TIPS_EVENT, play);
    return () => window.removeEventListener(RIVAL_TIPS_EVENT, play);
  }, [eventId, afterRival]);

  return (
    <section className="mat-surface rounded-xl border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setPlaying(!open);
          setOpen(!open);
        }}
        className="flex min-h-12 w-full items-center justify-between gap-2 px-4 text-left font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Karty na stůl: kdo na koho tipl
        <ChevronDown className={cn("size-4 shrink-0 transition-transform duration-500 ease-out motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      <Reveal open={open}>
        <ol className="flex flex-col gap-4 px-4 pb-4 [perspective:900px]">
          {fights.map((fight, i) => {
            const total = fight.forA.length + fight.forB.length;
            const delay = { animationDelay: `${300 + i * 160}ms` };
            const share = Math.round((fight.forA.length / total) * 100);
            return (
              <li key={fight.id} style={delay} className={cn("flex flex-col gap-1", playing && "tip-turn")}>
                <div className="flex justify-between gap-3 text-sm font-semibold">
                  <span className="min-w-0 truncate">{fight.a}</span>
                  <span className="min-w-0 truncate text-right">{fight.b}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="display-type w-7 text-xl tabular-nums">{fight.forA.length}</span>
                  <span className="flex h-2 flex-1 overflow-hidden bg-neutral-400 dark:bg-neutral-600">
                    <span
                      style={{ ...delay, width: `${share}%` }}
                      className={cn("origin-left bg-accent", playing && "tip-share")}
                    />
                  </span>
                  <span className="display-type w-7 text-right text-xl tabular-nums">{fight.forB.length}</span>
                </div>
                <div className="flex gap-4">
                  <Names people={fight.forA} />
                  <Names people={fight.forB} right />
                </div>
              </li>
            );
          })}
        </ol>
      </Reveal>
    </section>
  );
}
