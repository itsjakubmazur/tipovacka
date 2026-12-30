"use client";

import { useRouter } from "next/navigation";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";

/** The seasons people play in are one tap away; the decade of archive behind
 * them sits in one list instead of twelve pills. */
export function SeasonPicker({ season, recent, older }: { season: number; recent: number[]; older: number[] }) {
  const router = useRouter();
  const inOlder = older.includes(season);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="mat-surface inline-flex max-w-full p-1">
        <SegmentedControl
          ariaLabel="Sezóna"
          value={inOlder ? null : String(season)}
          segments={recent.map((year) => ({
            key: String(year),
            label: String(year),
            href: `/events?sezona=${year}`,
          }))}
        />
      </div>
      {older.length > 0 && (
        <select
          aria-label="Starší ročníky"
          value={inOlder ? String(season) : ""}
          onChange={(e) => router.push(`/events?sezona=${e.target.value}`)}
          className={cn(
            "h-11 rounded-full border px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-accent",
            inOlder ? "mat-accent-soft" : "mat-pill"
          )}
        >
          <option value="" disabled>
            Starší ročníky
          </option>
          {older.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
