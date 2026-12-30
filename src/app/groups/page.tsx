import Link from "next/link";
import { Users } from "lucide-react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PageHeading } from "@/components/ui/page-heading";
import { getPlayedSeason } from "@/lib/data/leaderboard";
import { cn } from "@/lib/utils";
import { CreateGroupForm } from "@/components/groups/create-group-form";
import { JoinGroupForm } from "@/components/groups/join-group-form";

export default async function GroupsPage() {
  const supabase = await createClient();

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    redirect("/login");
  }

  const { data: memberships } = await supabase
    .from("group_members")
    .select("group_id, groups(id, name)")
    .eq("user_id", userData.user.id);

  const groups = (memberships ?? [])
    .map((m) => m.groups as unknown as { id: string; name: string } | null)
    .filter((g): g is { id: string; name: string } => g !== null);

  // the board of each league, so the list says how you are doing and not just
  // that the league exists
  const season = await getPlayedSeason();
  const { data: boards } = groups.length
    ? await supabase
        .from("group_season_leaderboard")
        .select("group_id, user_id, nickname, points")
        .in("group_id", groups.map((g) => g.id))
        .eq("season", season)
        .order("points", { ascending: false })
        .order("fights_correct_winner", { ascending: false })
        .order("perfect_cards", { ascending: false })
        .order("earliest_prediction_at", { ascending: true, nullsFirst: false })
    : { data: [] };
  const me = userData.user.id;

  return (
    <div className="flex flex-col gap-4 px-4 py-8">
      <PageHeading>Mini-ligy</PageHeading>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">
        Privátní tabulka jen s vybranou partou. Hlavní žebříček party zůstává na Žebříčku.
      </p>

      <div className="flex flex-col gap-2 lg:grid lg:grid-cols-2 lg:gap-3">
        {groups.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-black/15 py-10 text-center lg:col-span-2 dark:border-white/15">
            <span className="flex size-11 items-center justify-center rounded-full bg-accent/15 text-yellow-700 dark:text-accent">
              <Users className="size-5" />
            </span>
            <p className="font-medium">Zatím nejsi v žádné skupině</p>
            <p className="max-w-xs text-sm text-neutral-600 dark:text-neutral-400">
              Založ si vlastní partu, nebo se připoj přes zvací kód od kámoše — formuláře máš níže.
            </p>
          </div>
        )}
        {groups.map((group) => {
          const board = (boards ?? []).filter((row) => row.group_id === group.id);
          const mine = board.findIndex((row) => row.user_id === me);
          return (
            <Link
              key={group.id}
              href={`/groups/${group.id}`}
              className="mat-surface mat-surface-interactive flex flex-col gap-3 rounded-xl border p-4 outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="display-type block break-words text-2xl leading-tight">{group.name}</span>
                  <span className="text-sm text-neutral-600 dark:text-neutral-400">Sezóna {season}</span>
                </span>
                {mine >= 0 && (
                  <span className="shrink-0 text-right">
                    <span className="display-type block text-3xl leading-none text-yellow-700 dark:text-accent">{mine + 1}.</span>
                    <span className="text-xs text-neutral-600 dark:text-neutral-400">ty z {board.length}</span>
                  </span>
                )}
              </span>
              {board.length > 0 && (
                <ol className="border-t border-black/5 pt-2 text-sm dark:border-white/10">
                  {board.slice(0, 3).map((row, i) => (
                    <li key={row.user_id} className={cn("flex justify-between gap-3 py-0.5", row.user_id === me && "font-semibold")}>
                      <span className="truncate">
                        {i + 1}. {row.nickname ?? "Bez přezdívky"}
                      </span>
                      <span className="tabular-nums">{row.points}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Link>
          );
        })}
      </div>

      {/* the two forms are alternatives to each other, so side by side on a
          wide screen reads better than one under the other */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        <CreateGroupForm />
        <JoinGroupForm />
      </div>
    </div>
  );
}
