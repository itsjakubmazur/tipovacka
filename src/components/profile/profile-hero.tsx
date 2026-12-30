import { BeltArt } from "@/components/belt/belt-art";
import { defensesLabel } from "@/components/belt/belt-card";
import { getPlayedSeason, getSeasonLeaderboard } from "@/lib/data/leaderboard";
import { getBelt, getDuelSeason } from "@/lib/data/rivalry";
import { loadSeasonStats, seasonBadges } from "@/lib/season-stats";
import { createClient } from "@/lib/supabase/server";

/** Who you are this season: name, place, points, duels, badges - and the
 * belt, if you are the one holding it. */
export async function ProfileHero({ userId, nickname, isAdmin }: { userId: string; nickname: string; isAdmin: boolean }) {
  const supabase = await createClient();
  const season = await getPlayedSeason();
  const [board, belt, duels, stats] = await Promise.all([
    getSeasonLeaderboard(season),
    getBelt().catch(() => null),
    getDuelSeason(season).catch(() => null),
    loadSeasonStats(supabase, userId, season),
  ]);
  const index = board.findIndex((row) => row.user_id === userId);
  const duel = duels?.table.find((row) => row.userId === userId);
  const badges = seasonBadges(stats);
  const figures = [
    ...(index >= 0
      ? [
          { value: `${index + 1}.`, label: `místo z ${board.length}` },
          { value: String(board[index].points), label: "bodů" },
          { value: `${stats.accuracy} %`, label: "trefených vítězů" },
        ]
      : []),
    ...(duel ? [{ value: `${duel.wins}–${duel.draws}–${duel.losses}`, label: "souboje V–R–P" }] : []),
  ];

  return (
    <header className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          Sezóna {season}
          {isAdmin && " · admin"}
        </p>
        <h1 className="display-type break-words text-5xl leading-tight lg:text-7xl">{nickname}</h1>
        {figures.length > 0 && (
          <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-3">
            {figures.map((f) => (
              <div key={f.label} className="flex flex-col-reverse">
                <dt className="text-xs text-neutral-600 dark:text-neutral-400">{f.label}</dt>
                <dd className="display-type text-3xl leading-none tabular-nums text-yellow-700 dark:text-accent">{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {badges.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {badges.map((badge) => (
              <li key={badge.key} className="mat-pill rounded-full border px-3 py-1 text-xs font-medium">
                {badge.label}
              </li>
            ))}
          </ul>
        )}
      </div>
      {belt?.holderId === userId && (
        <figure className="mx-auto w-full max-w-xs shrink-0 text-center lg:mx-0">
          <BeltArt title="Pás šampiona" className="w-full drop-shadow-[0_12px_20px_rgba(0,0,0,0.5)]" />
          <figcaption className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
            Pás je u tebe · {defensesLabel(belt.reign.defenses)}
          </figcaption>
        </figure>
      )}
    </header>
  );
}
