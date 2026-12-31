"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import { FighterForm } from "@/components/fighters/fighter-form";
import { FighterGauges } from "@/components/fighters/fighter-gauges";
import { FighterHistoryList } from "@/components/fighters/fighter-history-list";
import { FighterStage } from "@/components/fighters/fighter-stage";
import { FightLabel } from "@/components/fights/fight-label";
import { FightPreview } from "@/components/fights/fight-preview";
import { TaleOfTape } from "@/components/fights/tale-of-tape";
import { OctagonOverlay, useCloseOverlay, type Point } from "@/components/octagon-overlay";
import { fighterGauges } from "@/lib/fighter-gauges";
import { recentForm } from "@/lib/fighter-history";
import { splitName } from "@/lib/fighter-name";
import { cn } from "@/lib/utils";
import type { FighterCardSummary } from "@/lib/data/card-extras";
import type { FighterProfile } from "@/lib/data/fighter-profile";
import type { Fight } from "@/lib/types";

type Side = "a" | "b";
const SIDES: Side[] = ["a", "b"];

/** The fight introduced the way a fighting game does it: two men, one on
 * screen at a time, swipe or arrow between them and the same bars move to the
 * other one's numbers. Everything else known about the fight is underneath. */
export function FightDetail({ from, onClose, ...body }: BodyProps & { from: Point; onClose: () => void }) {
  return (
    <OctagonOverlay from={from} label={`${body.fight.fighter_a.name} vs ${body.fight.fighter_b.name}`} onClose={onClose}>
      <Body {...body} />
    </OctagonOverlay>
  );
}

type BodyProps = {
  fight: Fight;
  history?: Record<string, FighterCardSummary>;
  /** one line about the last time these two met */
  meeting?: string | null;
  pickedId: string | null;
  /** left out when nothing can be picked any more */
  onPick?: (fighterId: string) => void;
};

function Body({ fight, history, meeting, pickedId, onPick }: BodyProps) {
  const close = useCloseOverlay();
  const men = { a: fight.fighter_a, b: fight.fighter_b };
  const [side, setSide] = useState<Side>(pickedId === men.b.id || men.a.is_tba ? "b" : "a");
  const startSide = useRef(side);
  const [profiles, setProfiles] = useState<Partial<Record<Side, FighterProfile>>>({});
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const railRef = useRef<HTMLDivElement>(null);

  const idA = men.a.is_tba ? null : men.a.id;
  const idB = men.b.is_tba ? null : men.b.id;
  useEffect(() => {
    const abort = new AbortController();
    const load = async (id: string | null): Promise<FighterProfile | undefined> => {
      if (!id) return undefined;
      const response = await fetch(`/api/fighters/${id}`, { signal: abort.signal });
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    };
    Promise.all([load(idA), load(idB)]).then(
      ([a, b]) => {
        setProfiles({ a, b });
        setState("ready");
      },
      () => {
        if (!abort.signal.aborted) setState("failed");
      }
    );
    return () => abort.abort();
  }, [idA, idB]);

  // The rail is a plain scroller, so a finger gets the phone's own swipe. The
  // names trail behind the men by however far it is from rest.
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    if (startSide.current === "b") rail.scrollTo({ left: rail.clientWidth, behavior: "instant" });
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const at = rail.scrollLeft / rail.clientWidth;
        [...rail.children].forEach((slide, i) => (slide as HTMLElement).style.setProperty("--slide", (i - at).toFixed(3)));
        setSide(at < 0.5 ? "a" : "b");
      });
    };
    onScroll();
    rail.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      rail.removeEventListener("scroll", onScroll);
    };
  }, []);

  function show(next: Side) {
    const rail = railRef.current;
    if (!rail) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    rail.scrollTo({ left: next === "a" ? 0 : rail.clientWidth, behavior: still ? "instant" : "smooth" });
  }

  const other: Side = side === "a" ? "b" : "a";
  const man = men[side];
  const profile = profiles[side];
  const gauges = (key: Side) => fighterGauges(profiles[key]?.history ?? [], profiles[key]?.career ?? null);
  const tracked = profile?.career?.fights ?? 0;
  const last = splitName(man.name).last;

  return (
    <div
      className="mx-auto flex min-h-full max-w-6xl flex-col pt-[env(safe-area-inset-top)] lg:px-6"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") show("b");
        if (e.key === "ArrowLeft") show("a");
      }}
    >
      <div className="sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between gap-3 bg-background pl-4 lg:pl-0">
        <FightLabel fight={fight} rematch={Boolean(meeting)} />
        <button
          type="button"
          onClick={close}
          aria-label="Zavřít"
          className="flex size-12 shrink-0 items-center justify-center bg-black text-white outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        >
          <X className="size-5" />
        </button>
      </div>

      <div className="flex-1 lg:grid lg:grid-cols-[1.25fr_1fr] lg:items-start lg:gap-8 lg:py-4">
        <div className="lg:sticky lg:top-16">
          <div className="relative">
            <div ref={railRef} className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {SIDES.map((key) => (
                <div key={key} aria-hidden={key !== side} className="w-full shrink-0 snap-center overflow-hidden">
                  <FighterStage fighter={men[key]} eager className="h-full bg-surface" />
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => show(other)}
              aria-label={`Ukázat: ${men[other].name}`}
              className={cn(
                "absolute top-1/2 z-10 flex h-14 w-11 items-center justify-center bg-black text-white outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                other === "a" ? "left-0" : "right-0"
              )}
            >
              {other === "a" ? <ChevronLeft className="size-6" /> : <ChevronRight className="size-6" />}
            </button>
          </div>
          <div className="grid grid-cols-2">
            {SIDES.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === side}
                onClick={() => show(key)}
                className={cn(
                  "display-type min-h-12 truncate px-4 text-xl leading-[1.28] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent",
                  key === "b" ? "text-right" : "text-left",
                  key === side ? "bg-foreground text-background" : "bg-raised text-neutral-600 dark:text-neutral-300"
                )}
              >
                {splitName(men[key].name).last}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-8 px-4 py-6 lg:px-0 lg:py-0">
          <section className="flex flex-col gap-4">
            {state === "ready" && !man.is_tba ? (
              <>
                <FighterGauges gauges={gauges(side)} rival={men[other].is_tba ? undefined : gauges(other)} />
                <p className="text-xs text-neutral-600 dark:text-neutral-400">
                  Jen zápasy v Oktagonu.
                  {!men[other].is_tba && ` Značka na pruhu je ${splitName(men[other].name).last}.`}
                  {tracked > 0 && ` Zásahy a takedowny se měřily v ${tracked} z nich.`}
                </p>
              </>
            ) : (
              // as tall as the bars, so nothing jumps when they arrive
              <p className="min-h-52 text-sm text-neutral-600 dark:text-neutral-400">
                {man.is_tba ? "Soupeř ještě není známý." : state === "failed" ? "Čísla se nepodařilo načíst." : "Načítám čísla…"}
              </p>
            )}
          </section>

          <section>
            <h3 className="display-type mb-2 text-2xl leading-tight">Míry a forma</h3>
            <TaleOfTape fight={fight} history={history} />
            {meeting && (
              <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300">
                <strong className="text-foreground">Už se potkali.</strong> {meeting}
              </p>
            )}
          </section>

          {fight.preview && (
            <section>
              <h3 className="display-type mb-2 text-2xl leading-tight">O zápase</h3>
              <FightPreview fight={fight} />
            </section>
          )}

          {!man.is_tba && (
            <section className="flex flex-col gap-3">
              <h3 className="display-type text-2xl leading-[1.28]">{last}</h3>
              {man.bio && <p className="max-w-[65ch] text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">{man.bio}</p>}
              {profile && profile.history.length > 0 && (
                <>
                  <FighterForm form={recentForm(profile.history)} />
                  <FighterHistoryList history={profile.history.slice(0, 5)} />
                </>
              )}
              <Link
                href={`/fighters/${man.id}`}
                className="inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Celý profil
                <ArrowRight className="size-4" />
              </Link>
            </section>
          )}
        </div>
      </div>

      {onPick && !man.is_tba && (
        <div className="sticky bottom-0 z-20 bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 lg:px-0">
          <button
            type="button"
            onClick={() => {
              if (pickedId !== man.id) onPick(man.id);
              close();
            }}
            className={cn(
              "min-h-12 w-full px-4 text-base font-semibold outline-none focus-visible:ring-2 focus-visible:ring-foreground",
              pickedId === man.id ? "bg-raised" : "mat-accent"
            )}
          >
            {pickedId === man.id ? `${last} je tvůj tip, zpět na kartu` : `Tipnout: ${last}`}
          </button>
        </div>
      )}
    </div>
  );
}
