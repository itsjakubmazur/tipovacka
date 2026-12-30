"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { daysWord, longDateTime, shortDay } from "@/lib/format-date";
import { cn } from "@/lib/utils";

/** The next gala before its card opens for tipping (3 days before, 9:00
 * Prague), with the clock running down to that moment. Not a link: there is
 * nothing to open yet. As `lead` it heads the page, which between galas is the
 * one thing worth coming for. */
export function TeaserEventCard({
  title,
  subtitle,
  location,
  eventDateIso,
  openAtIso,
  imageUrl,
  href,
  lead = false,
  children,
}: {
  title: string;
  subtitle?: string | null;
  location: string | null;
  eventDateIso: string;
  openAtIso: string;
  imageUrl: string | null;
  /** Admins browsing in admin view get the same card everyone else sees, but
   * tappable - they can already open a draft's detail. */
  href?: string;
  lead?: boolean;
  /** what is already known about the night - the drawn duel */
  children?: React.ReactNode;
}) {
  const target = new Date(openAtIso).getTime();
  // Deliberately null on the first render. A countdown computed during SSR is
  // already stale by the time the browser hydrates (a minute can tick over in
  // between), and React reports that text difference as a hydration error
  // (#418). We render placeholders until mount, then tick.
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setRemaining(target - Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target]);

  const totalSec = remaining === null ? null : Math.max(0, Math.floor(remaining / 1000));
  const days = totalSec === null ? null : Math.floor(totalSec / 86400);
  const hours = totalSec === null ? null : Math.floor((totalSec % 86400) / 3600);
  const minutes = totalSec === null ? null : Math.floor((totalSec % 3600) / 60);
  const units = [
    { value: days, label: daysWord(days ?? 0) },
    { value: hours, label: "hod" },
    { value: minutes, label: "min" },
  ];

  const shell = cn(
    "mat-surface flex overflow-hidden rounded-xl border",
    lead ? "flex-col lg:col-span-3 lg:grid lg:grid-cols-[1.7fr_1fr]" : "min-h-28 lg:flex-col",
    href && "mat-surface-interactive outline-none focus-visible:ring-2 focus-visible:ring-accent"
  );
  const content = (
    <>
      {imageUrl && (
        <div className={cn("relative shrink-0", lead ? "aspect-[16/9] w-full" : "w-32 lg:aspect-[16/9] lg:w-full")}>
          <Image
            src={imageUrl}
            alt=""
            fill
            priority={lead}
            sizes={lead ? "(min-width: 1024px) 720px, 100vw" : "(min-width: 1024px) 380px, 128px"}
            className="object-cover"
          />
        </div>
      )}

      <div className={cn("flex min-w-0 flex-1 flex-col justify-center gap-4 p-4", lead && "lg:p-6", lead && !imageUrl && "lg:col-span-2")}>
        <div>
          <h2 className={cn("display-type leading-tight", lead ? "text-4xl lg:text-5xl" : "text-xl lg:text-2xl")}>{title}</h2>
          {subtitle && <p className="text-sm font-medium text-yellow-700 dark:text-accent">{subtitle}</p>}
          <p className="mt-0.5 text-sm text-neutral-600 dark:text-neutral-300">{longDateTime(eventDateIso)}</p>
          {location && <p className="text-sm text-neutral-600 dark:text-neutral-400">{location}</p>}
        </div>

        {lead && (
          <div className="grid max-w-sm grid-cols-4 gap-2">
            {units.map((u, i) => (
              <div key={i} className="overflow-hidden text-center">
                {/* keyed by the value so only the unit that changed rolls over */}
                <div
                  key={u.value ?? "-"}
                  className="animate-digit-roll display-type text-5xl leading-none tabular-nums text-yellow-700 dark:text-accent"
                >
                  {u.value ?? "–"}
                </div>
                <div className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">{u.label}</div>
              </div>
            ))}
          </div>
        )}
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          Tipování se otevře <strong className="text-black dark:text-white">{shortDay(openAtIso)} v 9:00</strong>
        </p>
        {children}
      </div>
    </>
  );

  return href ? (
    // Only ever set for an admin previewing a draft - rare, so prefetching
    // it in full whenever it's tappable at all is cheap, and it's exactly
    // the "open it long before tipping officially opens" case.
    <Link href={href} prefetch={true} className={shell}>
      {content}
    </Link>
  ) : (
    <div className={shell}>{content}</div>
  );
}
