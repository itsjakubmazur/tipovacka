import Image from "next/image";
import Link from "next/link";
import { Beer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PosterTransition } from "@/components/events/poster-transition";
import { TippingStatus } from "@/components/events/tipping-status";
import { longDateTime } from "@/lib/format-date";
import { cn } from "@/lib/utils";
import type { EventsListRow } from "@/lib/data/events-list";

export type EventCardStatus = "upcoming" | "locked" | "completed" | "archive";

// Deliberately about the *tipping* state, not the gala's - matching the
// status timeline on the event detail ("Tipování otevřené" -> "Tipování
// uzamčeno" -> "Vyhodnoceno"). Archivní turnaje jsme netipovali, takže nemají
// co vyhodnocovat - mají jen výsledky.
const STATUS_LABELS: Record<EventCardStatus, string> = {
  upcoming: "Otevřeno",
  locked: "Uzamčeno",
  completed: "Vyhodnoceno",
  archive: "Archiv",
};

export const eventLabel = (event: { number: number | null; name: string }) =>
  event.number ? `OKTAGON ${event.number}` : event.name;

/** One gala in the listing.
 *
 * The poster and the text never share space. OKTAGON prints names, a date and
 * its own logo all over the artwork, so any line laid on top of it fights
 * with a line underneath. The lead card gives the poster its full width with
 * the facts below; the rest are rows on a phone and small posters in the
 * desktop grid. */
export function EventCard({
  event,
  status,
  lead,
  prefetch,
  tipped,
  total,
}: {
  event: EventsListRow;
  status: EventCardStatus;
  lead: boolean;
  prefetch: boolean;
  tipped: number;
  total: number;
}) {
  const open = status === "upcoming";
  const watchParty = event.watch_party_enabled && status !== "completed" && (
    <Badge variant="info" className="w-fit gap-1">
      <Beer className="size-3.5 shrink-0" aria-hidden />
      Koukáme v garáži
    </Badge>
  );

  return (
    <Link
      href={`/events/${event.id}`}
      prefetch={prefetch ? true : undefined}
      className={cn(
        "mat-surface mat-surface-interactive flex overflow-hidden rounded-xl border outline-none focus-visible:ring-2 focus-visible:ring-accent",
        lead ? "flex-col lg:col-span-3 lg:grid lg:grid-cols-[1.7fr_1fr]" : "min-h-28 lg:flex-col"
      )}
    >
      {event.image_url && (
        <PosterTransition eventId={event.id}>
          <div
            className={cn(
              "relative shrink-0 overflow-hidden",
              lead ? "aspect-[16/9] w-full" : "w-32 lg:aspect-[16/9] lg:w-full"
            )}
          >
            <Image
              src={event.image_url}
              alt=""
              fill
              priority={lead}
              sizes={lead ? "(min-width: 1024px) 720px, 100vw" : "(min-width: 1024px) 380px, 128px"}
              className="object-cover"
            />
          </div>
        </PosterTransition>
      )}

      <div
        className={cn(
          "flex min-w-0 flex-1 justify-between gap-3 p-4",
          lead ? "flex-row lg:flex-col lg:p-6" : "flex-col gap-2 py-3"
        )}
      >
        <div className="min-w-0">
          <h2 className={cn("display-type leading-tight", lead ? "text-3xl lg:text-5xl" : "text-xl lg:text-2xl")}>
            {eventLabel(event)}
          </h2>
          {event.subtitle && (
            <p className="text-sm font-medium text-yellow-700 dark:text-accent">{event.subtitle}</p>
          )}
          <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-300">{longDateTime(event.event_date)}</p>
          {(lead || status !== "archive") && event.location && (
            <p className={cn("text-sm text-neutral-600 dark:text-neutral-400", !lead && "line-clamp-1")}>
              {event.location}
            </p>
          )}
          {open && total > 0 && (
            <div className="mt-2 flex flex-col gap-1.5">
              <p className="text-sm font-medium">
                {tipped >= total ? "Máš natipováno všechno" : `Tipnuto ${tipped} z ${total} zápasů`}
              </p>
              <div
                className="h-1.5 w-36 max-w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/15"
                role="progressbar"
                aria-valuenow={tipped}
                aria-valuemin={0}
                aria-valuemax={total}
                aria-label={`Tipnuto ${tipped} z ${total} zápasů`}
              >
                <div
                  className="h-full rounded-full bg-yellow-600 dark:bg-accent"
                  style={{ width: `${Math.min(100, Math.round((tipped / total) * 100))}%` }}
                />
              </div>
            </div>
          )}
        </div>
        {open && event.lock_at ? (
          <TippingStatus lockAtIso={event.lock_at}>{watchParty}</TippingStatus>
        ) : (
          <div className={cn("flex shrink-0 flex-wrap gap-1.5", lead && "flex-col items-end lg:items-start")}>
            {status !== "archive" && (
              <Badge variant={status === "locked" ? "info" : "secondary"}>{STATUS_LABELS[status]}</Badge>
            )}
            {watchParty}
          </div>
        )}
      </div>
    </Link>
  );
}
