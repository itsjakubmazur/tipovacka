"use client";

import Link from "next/link";
import { useState } from "react";
import { Check } from "lucide-react";
import { BeltMark } from "@/components/belt/belt-art";
import { CompareBar } from "@/components/leaderboard/compare-bar";
import { RankMedal } from "@/components/leaderboard/rank-medal";
import { useFlipList } from "@/lib/use-flip-list";
import { cn } from "@/lib/utils";

type SeasonLeaderboardRow = {
  user_id: string;
  nickname: string | null;
  points: number;
  duel_points?: number;
  events_played: number;
};

function galasWord(n: number): string {
  if (n === 1) return "galavečer";
  if (n >= 2 && n <= 4) return "galavečery";
  return "galavečerů";
}

export function SeasonCompareList({
  rows,
  season,
  currentUserId,
  beltHolderId,
}: {
  rows: SeasonLeaderboardRow[];
  season: number;
  currentUserId: string;
  beltHolderId?: string | null;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const rowRef = useFlipList(rows.map((r) => r.user_id));

  function toggle(userId: string) {
    setSelected((prev) => {
      if (prev.includes(userId)) return prev.filter((id) => id !== userId);
      if (prev.length === 2) return [prev[1], userId];
      return [...prev, userId];
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="mat-surface overflow-hidden">
      {rows.map((row, i) => {
        const gapToNext = i === 0 ? 0 : rows[i - 1].points - row.points;
        return (
        <div
          key={row.user_id}
          ref={rowRef(row.user_id)}
          className={cn(
            // same columns as the event board
            "relative flex min-h-16 items-center gap-3 border-b border-line px-3 py-2 last:border-b-0",
            row.user_id === currentUserId ? "row-me" : "bg-surface"
          )}
        >
          {row.user_id !== currentUserId && rows[0].points > 0 && (
            <span aria-hidden className="absolute inset-y-0 left-0 bg-raised" style={{ width: `${(row.points / rows[0].points) * 100}%` }} />
          )}
          <button
            type="button"
            onClick={() => toggle(row.user_id)}
            aria-label="Vybrat k porovnání"
            className={cn(
              "hit-area relative flex size-6 shrink-0 items-center justify-center rounded-md border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent",
              selected.includes(row.user_id)
                ? "mat-accent"
                : "mat-field"
            )}
          >
            {selected.includes(row.user_id) && <Check className="size-3.5" strokeWidth={3} />}
          </button>

          <span className="relative flex w-7 shrink-0 justify-center">
            <RankMedal rank={i + 1} />
          </span>

          <div className="relative min-w-0 flex-1">
            <Link
              href={`/leaderboard/u/${row.user_id}?season=${season}`}
              // podium + own row only, to spare the free-tier DB a
              // query storm (see EventCompareList)
              prefetch={i < 3 || row.user_id === currentUserId ? true : undefined}
              className="flex items-center gap-1.5 font-semibold hover:underline"
            >
              <span className="truncate">{row.nickname ?? "Bez přezdívky"}</span>
              {row.user_id === beltHolderId && <BeltMark />}
            </Link>
            <span className="block truncate text-sm text-neutral-600 dark:text-neutral-400">
              {row.events_played} {galasWord(row.events_played)}
              {row.duel_points ? ` · souboje +${row.duel_points}` : ""}
              {gapToNext > 0 && ` · −${gapToNext} na ${i}. místo`}
            </span>
          </div>

          <span className="display-type relative shrink-0 text-3xl leading-none tabular-nums">{row.points}</span>
        </div>
        );
      })}
      </div>

      <CompareBar
        names={selected.map((id) => rows.find((r) => r.user_id === id)?.nickname ?? "Bez přezdívky")}
        href={`/leaderboard/compare?a=${selected[0]}&b=${selected[1]}&season=${season}`}
        onClear={() => setSelected([])}
      />
    </div>
  );
}
