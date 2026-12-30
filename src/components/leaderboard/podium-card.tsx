"use client";

import Link from "next/link";
import { useState } from "react";
import { Share2 } from "lucide-react";
import { BeltArt } from "@/components/belt/belt-art";
import { Button } from "@/components/ui/button";
import { GeneratedCardImage } from "@/components/leaderboard/generated-card-image";
import { cn } from "@/lib/utils";

type Place = { rank: number; userId: string; nick: string; points: number };

/** The top three of a finished gala (or a whole finished season), as an actual podium.
 *
 * Drawn in plain markup rather than the shareable PNG: the picture cost a
 * couple of seconds and a poster-sized block on every visit, and three names in a
 * row is what the standings underneath already give you. A podium *shape*
 * reads as a ceremony instead of more data - and costs nothing to draw.
 *
 * The PNG still exists purely to be shared, and is generated on demand: the
 * share call fetches it itself, so it never needs to be on screen. Where the
 * native share sheet can't carry a file, it's revealed to be saved by hand. */
export function PodiumCard({
  eventLabel,
  places,
  detailQuery,
  imageUrl,
  heading,
  shareIntro = `Nejlepší tipeři na ${eventLabel}`,
}: {
  eventLabel: string;
  places: Place[];
  /** what the tipper links carry, e.g. "eventId=…" or "season=2026" */
  detailQuery: string;
  heading?: string;
  shareIntro?: string;
  imageUrl?: string | null;
}) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [sharing, setSharing] = useState(false);

  const query = new URLSearchParams({ event: eventLabel });
  for (const place of places) {
    query.set(`n${place.rank}`, place.nick);
    query.set(`p${place.rank}`, String(place.points));
  }
  if (imageUrl) query.set("img", imageUrl);
  const cardUrl = `/share/podium?${query.toString()}`;

  const byRank = new Map(places.map((p) => [p.rank, p]));

  async function share() {
    const text = `${shareIntro}: ${places
      .map((p) => `${p.rank}. ${p.nick} (${p.points} b.)`)
      .join(", ")}`;

    setSharing(true);
    try {
      if (navigator.share) {
        try {
          const blob = await fetch(cardUrl).then((r) => (r.ok ? r.blob() : Promise.reject()));
          const file = new File([blob], "tipovacka-podium.png", { type: "image/png" });
          if (navigator.canShare?.({ files: [file] })) {
            await navigator.share({ files: [file], text });
            return;
          }
        } catch {
          // image fetch failed or file sharing unsupported - fall through
        }
        try {
          await navigator.share({ title: "OKTAGON GARÁŽ Tipovačka", text, url: window.location.href });
          return;
        } catch {
          return;
        }
      }

      // No share sheet to hand it to - put the picture on screen so it can be
      // saved or copied, and take the text to the clipboard.
      setRevealed(true);
      await navigator.clipboard.writeText(text);
      setFeedback("Text zkopírován");
      setTimeout(() => setFeedback(null), 2000);
    } finally {
      setSharing(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      {heading && <h2 className="display-type mb-1 text-2xl leading-tight">{heading}</h2>}
      {/* The winner gets the poster, the other two share the line under it. */}
      <div className="grid grid-cols-2 gap-1.5">
        {[1, 2, 3].map((rank) => {
          const place = byRank.get(rank);
          if (!place) return null;
          const first = rank === 1;
          return (
            <Link
              key={rank}
              // arrives third, second, first
              style={{ animationDelay: `${(3 - rank) * 180}ms` }}
              href={`/leaderboard/u/${place.userId}?${detailQuery}`}
              className={cn(
                "cut animate-podium-step flex min-w-0 flex-col justify-between outline-none focus-visible:underline",
                first ? "col-span-2 gap-6 bg-accent p-5 text-black" : "gap-3 bg-surface p-4 [--c:12px]"
              )}
            >
              <span className={cn("flex items-start justify-between gap-3", first ? "text-base font-semibold" : "text-sm text-neutral-600 dark:text-neutral-400")}>
                <span>{first ? "Vítěz" : `${rank}. místo`}</span>
                {first && <BeltArt className="-mr-1 -mt-1 w-28" />}
              </span>
              <span className="flex items-end justify-between gap-3">
                <span
                  className={cn("display-type min-w-0 truncate leading-[1.1]", first ? "text-5xl" : "text-2xl")}
                  title={place.nick}
                >
                  {place.nick}
                </span>
                <span className={cn("display-type shrink-0 tabular-nums leading-[1.1]", first ? "text-5xl" : "text-2xl")}>{place.points}</span>
              </span>
            </Link>
          );
        })}
      </div>

      {revealed && <GeneratedCardImage src={cardUrl} alt={`Pódium ${eventLabel}`} />}

      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={sharing}
        onClick={share}
        className="self-start"
      >
        <Share2 className="size-4" />
        {feedback ?? (sharing ? "Připravuji…" : "Sdílet pódium")}
      </Button>
    </div>
  );
}
