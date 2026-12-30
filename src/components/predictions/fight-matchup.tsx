"use client";

import Image from "next/image";
import { cn } from "@/lib/utils";
import { splitName } from "@/lib/fighter-name";
import { METHOD_LABELS } from "@/lib/method-labels";
import type { Fight, Fighter } from "@/lib/types";

export type MatchupTone = "accent" | "blue";

const TAG_TONES: Record<MatchupTone, string> = {
  accent: "bg-black text-accent",
  blue: "bg-white text-blue-700",
};

/** The matchup: two corners meeting on a slant, a fighter in each, surnames
 * set as on a poster.
 *
 * The corner you pick floods with paint. That is the whole selected state -
 * no ring, no tick - and it is why a tipped card looks like nobody else's.
 * After the fight the loser goes grey, and a pick that missed loses its paint.
 *
 * Only what helps a glance is on the face (record, odds). Height, age, form
 * and the rest sit in TaleOfTape, one tap below.
 *
 * Shared by the tipping card, a tipper's breakdown, the comparison and a
 * fighter's history. */
export function FightMatchup({
  fight,
  tags,
  highlight,
  onPick,
  eager,
  hint,
  revealIndex = 0,
}: {
  fight: Fight;
  /** plates in the top corner of a fighter's half */
  tags?: { fighterId: string; label: string; tone: MatchupTone }[];
  /** paints the fighter's half */
  highlight?: { fighterId: string; tone: MatchupTone }[];
  /** makes each half a pick target */
  onPick?: (fighterId: string) => void;
  /** Load the photos immediately. Needed inside a modal: WebKit's lazy loading
   * is unreliable in a nested scroller and left halves blank there. */
  eager?: boolean;
  hint?: string;
  /** position on the card - results wipe in one after another */
  revealIndex?: number;
}) {
  const over = fight.status === "completed";
  const voided = fight.status === "no_contest" || fight.status === "cancelled";
  const sides = [
    { fighter: fight.fighter_a, odds: fight.odds_fighter_a, side: "a" as const },
    { fighter: fight.fighter_b, odds: fight.odds_fighter_b, side: "b" as const },
  ];
  const hasPhotos = sides.some(({ fighter }) => photoOf(fighter));
  const winner = over ? sides.find(({ fighter }) => fighter.id === fight.winner_fighter_id)?.fighter : undefined;

  return (
    <div className="fight relative isolate overflow-hidden">
      {sides.map(({ fighter, side }) => {
        const paints = highlight?.filter((h) => h.fighterId === fighter.id) ?? [];
        const missed = over && fight.winner_fighter_id !== fighter.id;
        return (
          <div key={fighter.id} aria-hidden>
            <div className={cn("corner", `corner-${side}`)} />
            {paints.map((paint, i) => (
              <div
                key={paint.tone}
                className={cn(
                  "corner",
                  `corner-${side}`,
                  onPick && "corner-flood",
                  // two people on the same man: each gets a half of his corner
                  i > 0 && "[--shape:inset(50%_0_0_0)]",
                  missed && paint.tone === "accent" ? "corner-missed" : `corner-${paint.tone}`
                )}
                style={i > 0 ? { clipPath: side === "a" ? "polygon(0 50%, 50% 50%, 45% 100%, 0 100%)" : "polygon(50% 50%, 100% 50%, 100% 100%, 45% 100%)" } : undefined}
              />
            ))}
          </div>
        );
      })}

      {onPick &&
        sides.map(({ fighter, side }) => (
          <button
            key={fighter.id}
            type="button"
            onClick={() => onPick(fighter.id)}
            aria-pressed={highlight?.some((h) => h.fighterId === fighter.id) ?? false}
            aria-label={`Tipnout ${fighter.name}`}
            className={cn(
              "absolute inset-y-0 z-20 w-1/2 outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-foreground",
              side === "a" ? "left-0" : "right-0"
            )}
          />
        ))}

      <div className="pointer-events-none relative z-10">
        <div className={cn("relative", hasPhotos ? "h-60 sm:h-72" : "h-14")}>
          {sides.map(({ fighter, side }) => {
            const src = photoOf(fighter);
            const own = (tags ?? []).filter((t) => t.fighterId === fighter.id);
            const grey = voided || (over && fight.winner_fighter_id !== fighter.id);
            return (
              <div key={fighter.id}>
                {src && (
                  // The filter sits on the box and the box on its own layer:
                  // iOS Safari otherwise sometimes never paints the photo
                  // inside a modal.
                  <div
                    className={cn(
                      "absolute inset-y-0 w-[56%] overflow-hidden [transform:translate3d(0,0,0)] transition-[filter,opacity] duration-1000 motion-reduce:transition-none",
                      side === "a" ? "left-0" : "right-0",
                      grey && "opacity-55 grayscale"
                    )}
                  >
                    <Image
                      src={src}
                      alt=""
                      width={400}
                      height={560}
                      sizes="(min-width: 640px) 320px, 240px"
                      loading={eager ? "eager" : undefined}
                      // cropped at the waist: a face you can read beats a pair
                      // of shorts
                      className={cn(
                        "absolute top-3 h-[138%] w-full object-contain",
                        side === "a" ? "left-0 object-left-top" : "right-0 object-right-top"
                      )}
                    />
                  </div>
                )}
                {own.length > 0 && (
                  <span className={cn("absolute top-0 z-10 flex flex-col", side === "a" ? "left-0 items-start" : "right-0 items-end")}>
                    {own.map((tag) => (
                      <span key={tag.label + tag.tone} className={cn("max-w-36 truncate px-2.5 py-1 text-xs font-semibold", TAG_TONES[tag.tone])}>
                        {tag.label}
                      </span>
                    ))}
                  </span>
                )}
              </div>
            );
          })}
          {hint && (
            <p className="absolute inset-x-0 bottom-3 z-10 mx-auto w-fit bg-black px-3 py-1.5 text-sm font-semibold text-white">{hint}</p>
          )}
          {over && (
            <p
              style={{ animationDelay: `${Math.min(revealIndex, 8) * 90}ms` }}
              className="animate-result-in absolute inset-x-0 bottom-0 z-10 mx-auto flex w-fit items-baseline gap-2 bg-black px-3 py-1.5 text-white"
            >
              <span className="display-type text-lg leading-none">{fight.method ? METHOD_LABELS[fight.method] : "Výsledek"}</span>
              <span className="text-xs tabular-nums">
                {[fight.result_round ? `${fight.result_round}. kolo` : null, fight.result_time].filter(Boolean).join(", ")}
              </span>
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 px-3 pb-3 pt-2.5">
          {sides.map(({ fighter, odds, side }) => {
            const { first, last } = splitName(fighter.name);
            const lost = over && fight.winner_fighter_id !== fighter.id;
            // two on the same man: his name sits on the lower, blue half
            const paints = highlight?.filter((h) => h.fighterId === fighter.id) ?? [];
            const paint = paints.some((h) => h.tone === "blue") ? "blue" : paints[0]?.tone;
            const painted = paint === "accent" ? !lost : Boolean(paint);
            return (
              <div
                key={fighter.id}
                className={cn(
                  "flex min-w-0 flex-col",
                  side === "b" && "items-end text-right",
                  painted ? (paint === "accent" ? "text-black" : "text-white") : "text-foreground",
                  lost && !painted && "opacity-70"
                )}
              >
                <span className={cn("flex max-w-full items-center gap-1.5 text-sm font-medium leading-5", side === "b" && "flex-row-reverse")}>
                  {fighter.flag_code && (
                    <Image
                      src={`https://flagcdn.com/h20/${fighter.flag_code}.png`}
                      alt={fighter.nationality ?? ""}
                      width={18}
                      height={12}
                      unoptimized
                      className="h-3 w-auto shrink-0"
                    />
                  )}
                  <span className="truncate">{first || "\u00a0"}</span>
                </span>
                <span
                  className="display-type whitespace-nowrap leading-[1.28]"
                  // as big as the surname lets it be in its half of the card
                  style={{ fontSize: `min(2.75rem, ${(78 / Math.max(last.length, 4)).toFixed(1)}cqi)` }}
                >
                  {last}
                </span>
                {!fighter.is_tba && (
                  <span className="mt-0.5 text-sm tabular-nums">
                    {fighter.record}
                    {!over && odds != null && (
                      <>
                        {fighter.record && <span aria-hidden className="mx-1.5 inline-block h-3 w-px translate-y-px bg-current opacity-40" />}
                        kurz <strong>{odds.toFixed(2).replace(".", ",")}</strong>
                      </>
                    )}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {/* the picture says who won by colour alone; this says it aloud */}
      {winner && <span className="sr-only">Vítěz: {winner.name}</span>}
    </div>
  );
}

/** The half-body cut-out; `fight_card_photo_url` is the tight head crop. */
function photoOf(fighter: Fighter) {
  return fighter.is_tba ? null : (fighter.photo_url ?? fighter.fight_card_photo_url);
}
