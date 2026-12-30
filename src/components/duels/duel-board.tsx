import Link from "next/link";
import { getDuelSeason } from "@/lib/data/rivalry";
import { FIRST_SEASON } from "@/lib/rivalry";
import { longDate } from "@/lib/format-date";
import { cn } from "@/lib/utils";

/** The duel table and the current round. */
export async function DuelBoard({ season, currentUserId }: { season: number; currentUserId: string }) {
  const { table, gala, duels } = await getDuelSeason(Math.max(season, FIRST_SEASON + 1));
  if (!gala) {
    return (
      <div className="mat-surface rounded-xl border p-6 text-center">
        <p className="display-type text-2xl">Souboje se teprve rozlosují</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-neutral-600 dark:text-neutral-400">
          Na každý galavečer dostaneš jednoho soupeře. Kdo z vás dá víc bodů, bere souboj. Losuje se,
          jakmile bude znát termín dalšího galavečera.
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{gala.label}</h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {gala.completed ? "Poslední odehrané kolo" : `Rozlosováno, hraje se ${longDate(gala.date)}`}
        </p>
        <ul className="mat-surface divide-y divide-black/5 rounded-xl border dark:divide-white/10">
          {duels.map((duel) => {
            const mine = duel.a === currentUserId || duel.b === currentUserId;
            const scored = duel.pointsA !== null || duel.pointsB !== null;
            return (
              <li key={duel.a} className={cn("flex min-h-12 items-center gap-3 px-4 py-2 text-sm", mine && "row-me font-semibold")}>
                <span className={cn("min-w-0 flex-1 truncate", duel.outcome === "b" && "text-neutral-600 dark:text-neutral-400")}>{duel.nickA}</span>
                <span className="display-type shrink-0 text-xl tabular-nums">
                  {scored ? `${duel.pointsA ?? "–"} : ${duel.pointsB ?? "–"}` : "VS"}
                </span>
                <span className={cn("min-w-0 flex-1 truncate text-right", duel.outcome === "a" && "text-neutral-600 dark:text-neutral-400")}>{duel.nickB}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Tabulka soubojů</h2>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Výhra 2 body, remíza 1. Při shodě rozhoduje rozdíl skóre.
        </p>
        {table.length === 0 ? (
          <p className="mat-surface rounded-xl border p-4 text-sm text-neutral-600 dark:text-neutral-400">
            Tabulka se rozjede po prvním vyhodnoceném galavečeru.
          </p>
        ) : (
          <ol className="mat-surface divide-y divide-black/5 rounded-xl border dark:divide-white/10">
            {table.map((row, i) => (
              <li key={row.userId} className={cn("flex min-h-12 items-center gap-3 px-4 py-2 text-sm", row.userId === currentUserId && "row-me")}>
                <span className="w-6 shrink-0 text-right font-semibold tabular-nums text-neutral-600 dark:text-neutral-400">{i + 1}.</span>
                <Link href={`/leaderboard/u/${row.userId}`} className="min-w-0 flex-1 truncate font-semibold hover:underline">{row.nickname}</Link>
                <span className="shrink-0 tabular-nums text-neutral-600 dark:text-neutral-400" title="výhry–remízy–prohry">
                  {row.wins}–{row.draws}–{row.losses}
                </span>
                <span className="w-10 shrink-0 text-right tabular-nums text-neutral-600 dark:text-neutral-400" title="rozdíl skóre">
                  {row.difference > 0 ? "+" : ""}{row.difference}
                </span>
                <span className="display-type w-7 shrink-0 text-right text-xl tabular-nums">{row.score}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
