import { VersusPoster } from "@/components/leaderboard/versus-poster";
import { Swords, Trophy } from "lucide-react";
import { BackLink } from "@/components/ui/back-link";
import { notFound, redirect } from "next/navigation";
import { getPlayedSeason } from "@/lib/data/leaderboard";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { COMPARE_B_TEXT } from "@/lib/compare-tone";
import { CompareFightCard } from "@/components/leaderboard/compare-fight-card";
import type { Fight, Prediction } from "@/lib/types";

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ a?: string; b?: string; season?: string; eventId?: string }>;
}) {
  const { a, b, season: rawSeason, eventId } = await searchParams;
  if (!a || !b) notFound();

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) redirect("/login");

  const { data: profiles, error: profilesError } = await supabase
    .from("profiles")
    .select("id, nickname")
    .in("id", [a, b]);

  if (profilesError) {
    return (
      <div className="flex flex-col gap-4 px-4 py-8">
        <BackLink href="/leaderboard">Zpět na žebříček</BackLink>
        <p className="text-sm text-red-600">Chyba při načítání porovnání: {profilesError.message}</p>
      </div>
    );
  }

  const profileA = profiles?.find((p) => p.id === a);
  const profileB = profiles?.find((p) => p.id === b);
  if (!profileA || !profileB) notFound();

  const nicknameA = profileA.nickname ?? "Bez přezdívky";
  const nicknameB = profileB.nickname ?? "Bez přezdívky";

  if (eventId) {
    const { data: event } = await supabase
      .from("events")
      .select("id, number, name, status, lock_at, actual_fotn_fight_id")
      .eq("id", eventId)
      .neq("status", "draft")
      .single();

    if (!event) notFound();

    // Same rule as the single-tipper detail: nobody's picks are shown before
    // the deadline, or you could just copy them. RLS already refuses to hand
    // other people's predictions to a normal user, but admins can read them
    // (they need "who hasn't tipped yet"), so without this check the compare
    // view leaked the whole card to an admin - and showed everyone else two
    // suspiciously empty columns.
    const locked =
      event.status === "completed" ||
      (event.lock_at ? new Date(event.lock_at) <= new Date() : false);

    if (!locked) {
      return (
        <div className="flex flex-col gap-4 px-4 py-8">
          <BackLink href={`/leaderboard?view=event&eventId=${eventId}`}>Zpět na žebříček</BackLink>
          <h1 className="sr-only">
            {nicknameA} vs {nicknameB}
          </h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {event.number ? `OKTAGON ${event.number}` : event.name}
          </p>
          <p className="text-neutral-600 dark:text-neutral-400">
            Tipy se zobrazí až po uzávěrce galavečera.
          </p>
        </div>
      );
    }

    const { data: fights } = await supabase
      .from("fights")
      .select(
        `id, weight_class, is_title_fight, is_main_event, card_order, rounds, status,
         winner_fighter_id, method, result_round, result_time, odds_fighter_a, odds_fighter_b,
         fighter_a:fighters!fights_fighter_a_id_fkey(id, oktagon_fighter_id, name, nickname, photo_url, fight_card_photo_url, bio, record, oktagon_rank, oktagon_rank_change, oktagon_slug, weight_kg, height_cm, birth_date, nationality, flag_code, is_tba),
         fighter_b:fighters!fights_fighter_b_id_fkey(id, oktagon_fighter_id, name, nickname, photo_url, fight_card_photo_url, bio, record, oktagon_rank, oktagon_rank_change, oktagon_slug, weight_kg, height_cm, birth_date, nationality, flag_code, is_tba)`
      )
      .eq("event_id", eventId)
      .order("card_order", { ascending: false });

    const fightIds = (fights ?? []).map((f) => f.id);

    const [
      { data: predictions },
      { data: bonusPredictions },
      { data: leaderboardRows },
      { data: boldPicks },
    ] = await Promise.all([
      supabase
        .from("predictions")
        .select("fight_id, user_id, predicted_winner_id, predicted_method, predicted_round, points")
        .in("user_id", [a, b])
        .in("fight_id", fightIds.length ? fightIds : ["00000000-0000-0000-0000-000000000000"]),
      supabase
        .from("bonus_predictions")
        .select("user_id, predicted_fotn_fight_id, points")
        .eq("event_id", eventId)
        .in("user_id", [a, b]),
      supabase
        .from("event_leaderboard")
        .select("user_id, points")
        .eq("event_id", eventId)
        .in("user_id", [a, b]),
      // jistotka doubles a fight's points on the board - without this the
      // comparison quietly understates whoever staked theirs here
      supabase
        .from("bold_picks")
        .select("user_id, fight_id")
        .eq("event_id", eventId)
        .in("user_id", [a, b]),
    ]);

    const boldByUser = new Map((boldPicks ?? []).map((p) => [p.user_id, p.fight_id]));

    const predictionByFight = new Map<string, { a: Prediction | null; b: Prediction | null }>();
    for (const fightId of fightIds) {
      predictionByFight.set(fightId, { a: null, b: null });
    }
    for (const p of predictions ?? []) {
      const entry = predictionByFight.get(p.fight_id);
      if (!entry) continue;
      if (p.user_id === a) entry.a = p;
      else entry.b = p;
    }

    const bonusA = (bonusPredictions ?? []).find((bp) => bp.user_id === a) ?? null;
    const bonusB = (bonusPredictions ?? []).find((bp) => bp.user_id === b) ?? null;
    const fightById = new Map((fights ?? []).map((f) => [f.id, f]));
    const bonusFightA = bonusA ? fightById.get(bonusA.predicted_fotn_fight_id) : null;
    const bonusFightB = bonusB ? fightById.get(bonusB.predicted_fotn_fight_id) : null;
    const actualFotnFight = event.actual_fotn_fight_id ? fightById.get(event.actual_fotn_fight_id) : null;

    const totalA = (leaderboardRows ?? []).find((r) => r.user_id === a)?.points ?? 0;
    const totalB = (leaderboardRows ?? []).find((r) => r.user_id === b)?.points ?? 0;

    return (
      <div className="flex flex-col gap-4 px-4 py-8">
        <BackLink href={`/leaderboard?view=event&eventId=${eventId}`}>Zpět na žebříček</BackLink>

        <h1 className="sr-only">
          {nicknameA} vs {nicknameB}
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {event.number ? `OKTAGON ${event.number}` : event.name}
        </p>

        <div className="cut">
          <VersusPoster
            a={{ nick: nicknameA, points: totalA }}
            b={{ nick: nicknameB, points: totalB }}
            lead={totalA === totalB ? null : totalA > totalB ? "a" : "b"}
          />
        </div>

        {(bonusFightA || bonusFightB || actualFotnFight) && (
          <div className="mat-surface rounded-xl border p-4 text-sm">
            <p className="flex items-center gap-1.5 font-semibold">
              <Swords className="size-4 text-yellow-700 dark:text-accent" />
              Zápas večera
            </p>
            <p className="text-yellow-700 dark:text-accent">
              {nicknameA}:{" "}
              {bonusFightA ? (
                <span className="text-neutral-700 dark:text-neutral-300">
                  {(bonusFightA as unknown as Fight).fighter_a.name} vs {(bonusFightA as unknown as Fight).fighter_b.name}
                  {bonusA?.points != null && (
                    <span className="ml-2 font-semibold">
                      {bonusA.points > 0 ? `Trefeno! +${bonusA.points} b.` : "Netrefeno."}
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-neutral-500 dark:text-neutral-400">bez tipu</span>
              )}
            </p>
            <p className={COMPARE_B_TEXT}>
              {nicknameB}:{" "}
              {bonusFightB ? (
                <span className="text-neutral-700 dark:text-neutral-300">
                  {(bonusFightB as unknown as Fight).fighter_a.name} vs {(bonusFightB as unknown as Fight).fighter_b.name}
                  {bonusB?.points != null && (
                    <span className="ml-2 font-semibold">
                      {bonusB.points > 0 ? `Trefeno! +${bonusB.points} b.` : "Netrefeno."}
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-neutral-500 dark:text-neutral-400">bez tipu</span>
              )}
            </p>
            {actualFotnFight && (
              <p className="mt-1 text-xs font-medium">
                <Trophy className="mr-1 inline size-3.5 text-yellow-700 dark:text-accent" />
                Vyhlášený:{" "}
                <span className="text-yellow-700 dark:text-accent">
                  {(actualFotnFight as unknown as Fight).fighter_a.name} vs {(actualFotnFight as unknown as Fight).fighter_b.name}
                </span>
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3">
          {(fights ?? []).map((fight) => {
            const entry = predictionByFight.get(fight.id);
            return (
              <CompareFightCard
                key={fight.id}
                fight={fight as unknown as Fight}
                predictionA={entry?.a ?? null}
                predictionB={entry?.b ?? null}
                nicknameA={nicknameA}
                nicknameB={nicknameB}
                boldA={boldByUser.get(a) === fight.id}
                boldB={boldByUser.get(b) === fight.id}
              />
            );
          })}
        </div>
      </div>
    );
  }

  const season = rawSeason ? Number(rawSeason) : await getPlayedSeason();

  const { data: events } = await supabase
    .from("events")
    .select("id, number, name, event_date")
    .neq("status", "draft")
    .eq("is_archive", false)
    .order("event_date", { ascending: false });

  const eventsInSeason = (events ?? []).filter(
    (e) => new Date(e.event_date).getFullYear() === season
  );
  const eventIds = eventsInSeason.map((e) => e.id);

  const { data: rows } = await supabase
    .from("event_leaderboard")
    .select("event_id, user_id, points, perfect_card")
    .in("user_id", [a, b])
    .in("event_id", eventIds.length ? eventIds : ["00000000-0000-0000-0000-000000000000"]);

  const pointsByEvent = new Map<string, { a: number | null; b: number | null }>();
  for (const event of eventsInSeason) {
    pointsByEvent.set(event.id, { a: null, b: null });
  }
  let perfectCardsA = 0;
  let perfectCardsB = 0;
  for (const row of rows ?? []) {
    const entry = pointsByEvent.get(row.event_id);
    if (!entry) continue;
    if (row.user_id === a) {
      entry.a = row.points;
      if (row.perfect_card) perfectCardsA++;
    } else {
      entry.b = row.points;
      if (row.perfect_card) perfectCardsB++;
    }
  }

  let winsA = 0;
  let winsB = 0;
  let ties = 0;
  let totalA = 0;
  let totalB = 0;
  for (const event of eventsInSeason) {
    const entry = pointsByEvent.get(event.id)!;
    if (entry.a == null && entry.b == null) continue;
    totalA += entry.a ?? 0;
    totalB += entry.b ?? 0;
    // A gala only one of them tipped is points on the board, not a night won.
    if (entry.a == null || entry.b == null) continue;
    if (entry.a > entry.b) winsA++;
    else if (entry.b > entry.a) winsB++;
    else ties++;
  }

  const seasonNotes = (wins: number, perfect: number) =>
    [`${wins}× lepší večer`, perfect > 0 ? `${perfect}× perfektní karta` : null].filter((note) => note !== null);

  return (
    <div className="flex flex-col gap-4 px-4 py-8">
      <BackLink href={`/leaderboard?view=season`}>Zpět na žebříček</BackLink>

      <h1 className="sr-only">
        {nicknameA} vs {nicknameB}
      </h1>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">Sezóna {season}</p>

      <div className="cut">
        <VersusPoster
          a={{ nick: nicknameA, points: totalA, notes: seasonNotes(winsA, perfectCardsA) }}
          b={{ nick: nicknameB, points: totalB, notes: seasonNotes(winsB, perfectCardsB) }}
          lead={totalA === totalB ? null : totalA > totalB ? "a" : "b"}
        />
      </div>

      {ties > 0 && (
        <p className="text-center text-xs text-neutral-600 dark:text-neutral-300">{ties}× shodný počet bodů</p>
      )}

      <div className="mat-surface overflow-hidden">
        {eventsInSeason.map((event) => {
          const entry = pointsByEvent.get(event.id)!;
          if (entry.a == null && entry.b == null) return null;
          const { a: pa, b: pb } = entry;
          const both = pa != null && pb != null;
          return (
            <div
              key={event.id}
              className="flex min-h-14 items-center justify-between border-b border-line px-4 py-2 text-sm last:border-b-0"
            >
              <span className={cn("display-type w-12 text-3xl leading-tight tabular-nums", both && pa < pb && "text-neutral-500 dark:text-neutral-500", pa == null && "text-neutral-600 dark:text-neutral-400")}>{pa ?? "–"}</span>
              <span className="flex-1 px-3 text-center text-neutral-600 dark:text-neutral-400">
                {event.number ? `OKTAGON ${event.number}` : event.name}
                {!both && <span className="block text-xs">{pa == null ? nicknameA : nicknameB}: bez tipů</span>}
              </span>
              <span className={cn("display-type w-12 text-right text-3xl leading-tight tabular-nums", both && pb < pa && "text-neutral-500 dark:text-neutral-500", pb == null && "text-neutral-600 dark:text-neutral-400")}>{pb ?? "–"}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
