"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { daysWord } from "@/lib/format-date";
import { cn } from "@/lib/utils";

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Badge + live countdown for a gala whose tipping is still open.
 *
 * The countdown never shows more than three boxes: the set switches to finer
 * units as the deadline approaches, so it can't grow wide enough to squeeze
 * the card's text on a narrow phone. Under an hour it turns red.
 *
 * Rendering starts with no countdown at all and it appears on mount - a
 * time-derived value rendered during SSR would disagree with what the browser
 * computes at hydration (React error #418). */
export function TippingStatus({
  lockAtIso,
  children,
}: {
  lockAtIso: string;
  /** Rendered directly under the status badge, above the countdown - the
   * column is justify-between, so anything belonging *with* the badge has
   * to sit inside its group rather than as a third child. */
  children?: React.ReactNode;
}) {
  const target = new Date(lockAtIso).getTime();
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setRemaining(target - Date.now());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [target]);

  // Once the deadline passes we flip the badge ourselves, so the card doesn't
  // keep claiming tipping is open until the page is reloaded.
  const locked = remaining !== null && remaining <= 0;
  const showCountdown = remaining !== null && remaining > 0;

  let units: { value: string; label: string }[] = [];
  let urgent = false;
  if (showCountdown) {
    const totalSec = Math.floor(remaining / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    const seconds = totalSec % 60;

    if (days >= 1) {
      units = [
        { value: String(days), label: daysWord(days) },
        { value: pad(hours), label: "hod" },
        { value: pad(minutes), label: "min" },
      ];
    } else if (remaining >= 3_600_000) {
      units = [
        { value: pad(hours), label: "hod" },
        { value: pad(minutes), label: "min" },
        { value: pad(seconds), label: "s" },
      ];
    } else {
      urgent = true;
      units = [
        { value: pad(minutes), label: "min" },
        { value: pad(seconds), label: "s" },
      ];
    }
  }

  return (
    <div className="flex shrink-0 flex-col items-end justify-between gap-2 lg:items-start">
      <div className="flex flex-col items-end gap-1.5 lg:items-start">
        <Badge variant={locked ? "secondary" : "accent"}>{locked ? "Uzamčeno" : "Otevřeno"}</Badge>
        {children}
      </div>

      {showCountdown && (
        <div className="flex gap-2.5">
          {units.map((u) => (
            <div key={u.label} className="min-w-8 text-center">
              <div
                className={cn(
                  "display-type text-2xl leading-none tabular-nums lg:text-4xl",
                  urgent ? "text-red-600 dark:text-red-400" : "text-yellow-700 dark:text-accent"
                )}
              >
                {u.value}
              </div>
              <div className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">{u.label}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
