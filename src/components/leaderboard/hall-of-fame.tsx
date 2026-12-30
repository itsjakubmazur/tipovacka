import Link from "next/link";
import { getHallOfFameData, getIsSeasonOver, getPlayedSeason } from "@/lib/data/leaderboard";
import { BeltCard } from "@/components/belt/belt-card";
import { RankMedal } from "@/components/leaderboard/rank-medal";

type SeasonRow = {
  season: number;
  user_id: string;
  nickname: string | null;
  points: number;
  perfect_cards: number;
};

/** Per-season podium list - rendered as the "Síň slávy" view of the
 * leaderboard page. Zero personalization, so it's served entirely from the
 * cached getHallOfFameData() - instant on repeat visits. */
export async function HallOfFame() {
  const rows = await getHallOfFameData();

  const bySeason = new Map<number, SeasonRow[]>();
  for (const row of rows as SeasonRow[]) {
    const list = bySeason.get(row.season) ?? [];
    list.push(row);
    bySeason.set(row.season, list);
  }

  const currentSeason = await getPlayedSeason();
  const currentRunning = !(await getIsSeasonOver(currentSeason));
  const seasons = Array.from(bySeason.keys()).sort((a, b) => b - a);

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-2 lg:items-start">
      <BeltCard history />

      <div className="flex flex-col gap-6">
        {seasons.length === 0 && (
          <p className="text-neutral-600 dark:text-neutral-400">Zatím žádná odehraná sezóna.</p>
        )}
        {seasons.map((season) => {
          const running = season === currentSeason && currentRunning;
          const all = bySeason.get(season)!;
          const [champion, ...others] = all.slice(0, 3);
          const perfect = all.reduce((sum, row) => sum + row.perfect_cards, 0);
          return (
            <section key={season} className="mat-surface overflow-hidden rounded-xl border">
              <Link
                href={`/leaderboard/u/${champion.user_id}?season=${season}`}
                className="flex items-end justify-between gap-4 p-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="min-w-0">
                  <h2 className="text-sm text-neutral-600 dark:text-neutral-300">
                    {running ? `Vede sezónu ${season}` : `Šampion sezóny ${season}`}
                  </h2>
                  <span className="display-type block break-words text-4xl leading-tight">
                    {champion.nickname ?? "Bez přezdívky"}
                  </span>
                </span>
                <span className="display-type shrink-0 text-6xl leading-none tabular-nums text-yellow-700 dark:text-accent">
                  {champion.points}
                </span>
              </Link>
              <div className="divide-y divide-black/5 border-t border-black/5 dark:divide-white/5 dark:border-white/10">
                {others.map((row, i) => (
                  <Link
                    key={row.user_id}
                    href={`/leaderboard/u/${row.user_id}?season=${season}`}
                    className="flex min-h-12 items-center gap-3 px-4 outline-none transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-accent dark:hover:bg-white/5"
                  >
                    <RankMedal rank={i + 2} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{row.nickname ?? "Bez přezdívky"}</span>
                    <span className="display-type text-xl tabular-nums">{row.points}</span>
                  </Link>
                ))}
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-black/5 px-4 py-3 text-sm text-neutral-600 dark:border-white/10 dark:text-neutral-300">
                <span>
                  {all.length} {all.length === 1 ? "tipér" : all.length <= 4 ? "tipéři" : "tipérů"}
                  {perfect > 0 && ` · perfektní karta ${perfect}×`}
                </span>
                <Link href={`/wrapped?season=${season}`} className="hit-area font-semibold underline underline-offset-4">
                  Tvoje sezóna v číslech
                </Link>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
