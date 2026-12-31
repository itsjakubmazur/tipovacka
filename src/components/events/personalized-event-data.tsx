import { Fragment } from "react";
import { Wallet } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { FightTipCard } from "@/components/predictions/fight-tip-card";
import { FotnPicker } from "@/components/predictions/fotn-picker";
import { JumpToUntipped } from "@/components/predictions/jump-to-untipped";
import { EventStatusTimeline } from "@/components/events/event-status-timeline";
import { EventComments } from "@/components/events/event-comments";
import { EventPayoutPool } from "@/components/events/event-payout-pool";
import { PrepaidPool } from "@/components/events/prepaid-pool";
import { StartovneGate, StartovneJump } from "@/components/events/startovne-gate";
import { FightNightLive } from "@/components/events/fight-night-live";
import { WhoHasntTipped } from "@/components/events/who-hasnt-tipped";
import { WatchParty } from "@/components/events/watch-party";
import { TipsReveal } from "@/components/events/tips-reveal";
import { loadRivalTips, MyDuel } from "@/components/duels/my-duel";
import { CardViewProvider, CardViewToggle } from "@/components/predictions/card-view";
import { FightSlot } from "@/components/predictions/fight-slot";
import { getBelt, getMyDuel } from "@/lib/data/rivalry";
import { FastTipOverlay } from "@/components/predictions/fast-tip-overlay";
import { TipActionBar } from "@/components/predictions/tip-action-bar";
import { BoldPickIntro } from "@/components/predictions/bold-pick-intro";
import { Confetti } from "@/components/confetti";
import { isPrepaid, paymentMessage } from "@/lib/startovne";
import { cn } from "@/lib/utils";
import { CARD_SEGMENT_LABELS } from "@/lib/card-segments";
import type { Fight, Prediction } from "@/lib/types";
import type { EventRow, FinalStandingRow, ConsensusPick } from "@/lib/data/event-detail";
import type { CardExtras } from "@/lib/data/card-extras";

/** Everything about this gala that's specific to the logged-in viewer: their
 * own predictions, bold pick, FOTN pick, rank, admin flags - fetched fresh on
 * every request (no cache), while the shared shell around it (poster, fight
 * card data) is served from getEventShared()'s cache. Streamed in
 * via Suspense so the shell paints immediately. */
export async function PersonalizedEventData({
  eventId,
  userId,
  event,
  fights,
  finalStandings,
  allPredictions,
  cardExtras,
  locked,
  viewModeCookie,
  fullCards,
}: {
  eventId: string;
  userId: string;
  event: EventRow;
  fights: Fight[];
  finalStandings: FinalStandingRow[];
  allPredictions: ConsensusPick[];
  cardExtras: CardExtras;
  locked: boolean;
  viewModeCookie: string | undefined;
  /** this device asked for full cards instead of lines on graded galas */
  fullCards: boolean;
}) {
  const supabase = await createClient();
  const prepaid = isPrepaid(event) && !event.is_archive;

  const [
    { data: profile },
    { data: bonusPrediction },
    { data: boldPick },
    { data: myLeaderboardRow },
    { data: predictions },
    { data: everyBold },
    belt,
    duel,
    { data: payments },
    { data: startovneAccount },
  ] = await Promise.all([
    supabase.from("profiles").select("is_admin, is_superadmin, nickname").eq("id", userId).single(),
    supabase
      .from("bonus_predictions")
      .select("predicted_fotn_fight_id, points")
      .eq("user_id", userId)
      .eq("event_id", eventId)
      .maybeSingle(),
    supabase.from("bold_picks").select("fight_id").eq("user_id", userId).eq("event_id", eventId).maybeSingle(),
    // event_leaderboard already folds in the FOTN and perfect-card bonuses,
    // so "Tvé body" always matches the leaderboard exactly.
    supabase
      .from("event_leaderboard")
      .select("points")
      .eq("event_id", eventId)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("predictions")
      .select("fight_id, predicted_winner_id, predicted_method, predicted_round, points, updated_at, fights!inner(event_id)")
      .eq("fights.event_id", eventId)
      .eq("user_id", userId),
    // RLS opens other people's jistotky at the lock, not a minute sooner
    locked && !event.is_archive
      ? supabase.from("bold_picks").select("fight_id, profiles(nickname)").eq("event_id", eventId)
      : Promise.resolve({ data: null }),
    getBelt(),
    event.is_archive ? null : getMyDuel(eventId, userId),
    prepaid
      ? supabase.from("event_payouts").select("user_id, paid, revoked_at").eq("event_id", eventId)
      : Promise.resolve({ data: null }),
    prepaid && !locked ? supabase.rpc("startovne_account") : Promise.resolve({ data: null }),
  ]);

  const isAdmin = profile?.is_admin ?? false;
  // Same "browse as a regular tipper" preference the events listing uses for
  // draft visibility - a superadmin testing what everyone else sees
  // shouldn't still get the payout checklist's admin powers.
  const isSuperadmin = (profile?.is_superadmin ?? false) && viewModeCookie === "admin";

  const myPayment = payments?.find((p) => p.user_id === userId);
  const paidCount = payments?.filter((p) => p.paid).length ?? 0;
  const revoked = Boolean(myPayment?.revoked_at) && !myPayment?.paid;
  const unpaid = prepaid && !myPayment?.paid;
  /** the card can be read, but not tipped until startovné is in */
  const gated = unpaid && !locked;
  const eventLabel = event.number ? `OKTAGON ${event.number}` : event.name;

  const boldFightId = boldPick?.fight_id ?? null;
  const scoredSoFar = myLeaderboardRow?.points ?? 0;

  const standings = finalStandings ?? [];
  const myRankIndex = standings.findIndex((r) => r.user_id === userId);
  const finalRank = myRankIndex >= 0 ? myRankIndex + 1 : null;
  const participants = standings.length || null;
  const standingRows = standings.map((r) => ({
    userId: r.user_id,
    nickname: r.nickname ?? "Bez přezdívky",
    points: r.points,
  }));

  const predictionByFight = new Map<string, Prediction>(
    (predictions ?? []).map((p) => [p.fight_id, p as unknown as Prediction])
  );

  // while the gala runs; afterwards the answer is in the points
  const rivalTips =
    duel?.b && locked && event.status !== "completed"
      ? await loadRivalTips(eventId, duel.b, fights, predictionByFight)
      : [];

  const fotnOptions = fights
    .filter((fight) => fight.status !== "cancelled")
    .map((fight) => ({
      id: fight.id,
      fighterAName: fight.fighter_a.name,
      fighterBName: fight.fighter_b.name,
    }));

  const actualFotnFight = fights.find((f) => f.id === event.actual_fotn_fight_id);

  const cancelledFights = fights.filter((f) => f.status === "cancelled");

  const { rows: fightsWithHeaders } = fights
    .filter((f) => f.status !== "cancelled")
    .reduce<{
      rows: { fight: Fight; showSegmentHeader: boolean }[];
      lastSegment: Fight["card_segment"];
    }>(
      (acc, fight) => {
        const showSegmentHeader = Boolean(fight.card_segment && fight.card_segment !== acc.lastSegment);
        return {
          rows: [...acc.rows, { fight, showSegmentHeader }],
          lastSegment: fight.card_segment ?? acc.lastSegment,
        };
      },
      { rows: [], lastSegment: null }
    );

  // the running order ends with the main event, so it leads the list; the flag
  // can be missing when the original main event fell off the card
  const graded = event.status === "completed";
  const headlinerId = graded
    ? (fightsWithHeaders.find(({ fight }) => fight.is_main_event) ?? fightsWithHeaders[0])?.fight.id
    : undefined;

  const picksByFight = new Map<string, Map<string, string[]>>();
  for (const p of allPredictions) {
    const names = picksByFight.get(p.fight_id) ?? new Map<string, string[]>();
    const list = names.get(p.predicted_winner_id) ?? [];
    list.push(p.profiles?.nickname ?? "Bez přezdívky");
    names.set(p.predicted_winner_id, list);
    picksByFight.set(p.fight_id, names);
  }

  const boldKeys = new Set(
    ((everyBold ?? []) as unknown as { fight_id: string; profiles: { nickname: string | null } | null }[]).map(
      (b) => `${b.fight_id}|${b.profiles?.nickname ?? "Bez přezdívky"}`
    )
  );
  const revealed = fights
    .filter((f) => f.status !== "cancelled" && picksByFight.has(f.id))
    .sort((a, b) => a.card_order - b.card_order)
    .map((f) => {
      const side = (fighterId: string) =>
        (picksByFight.get(f.id)?.get(fighterId) ?? []).map((nickname) => ({
          nickname,
          bold: boldKeys.has(`${f.id}|${nickname}`),
        }));
      return { id: f.id, a: f.fighter_a.name, b: f.fighter_b.name, forA: side(f.fighter_a.id), forB: side(f.fighter_b.id) };
    })
    .filter((f) => f.forA.length + f.forB.length > 0);

  // cancelled/no_contest fights don't count toward either side of "X z Y" -
  // matches event_leaderboard's own treatment of them as if they were never
  // on the card at all.
  const countableFights = fights.filter((f) => f.status !== "cancelled" && f.status !== "no_contest");
  const countableFightIds = new Set(countableFights.map((f) => f.id));
  const gradedFights = countableFights.filter((f) => f.status === "completed");
  const countablePredictions = (predictions ?? []).filter((p) => countableFightIds.has(p.fight_id));

  const tippableFightIds = fights
    .filter((fight) => fight.status === "scheduled" && !fight.fighter_a.is_tba && !fight.fighter_b.is_tba)
    .map((f) => f.id);
  const untippedFightIds = tippableFightIds.filter((fid) => !predictionByFight.has(fid));

  // Fast-tip carousel works over the tippable fights in running order (main
  // event as the finale), with the viewer's current picks.
  const tippableFightsAsc = fights
    .filter((f) => f.status === "scheduled" && !f.fighter_a.is_tba && !f.fighter_b.is_tba)
    .sort((a, b) => a.card_order - b.card_order);
  const fastTipPredictions: Record<string, Prediction> = Object.fromEntries(
    tippableFightsAsc.filter((f) => predictionByFight.has(f.id)).map((f) => [f.id, predictionByFight.get(f.id)!])
  );

  return (
    <>
      {/* you won the night - celebrate every time it's opened, it's a few
          seconds and never takes a tap */}
      {event.status === "completed" && finalRank === 1 && <Confetti onceKey={`event-win:${eventId}`} />}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] lg:gap-6">
        <aside className="contents lg:col-start-2 lg:row-start-1 lg:block">
          <div className="flex flex-col gap-4 lg:sticky lg:top-20 lg:-mx-3 lg:h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:overscroll-contain lg:px-3 lg:pb-2">
            <h2 className="display-type hidden text-3xl leading-tight lg:block">
              Přehled
            </h2>
            {/* Archivní turnaj se neodehrál v tipovačce - časomíra o
                tipování, bodech a pořadí by u něj jen lhala nulami. Místo ní
                jedna věta, proč tu ten galavečer vlastně je. */}
            {event.is_archive && (
              <div className="mat-surface rounded-xl border p-4">
                <p className="display-type text-3xl leading-tight">
                  Archiv OKTAGONU
                </p>
                <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
                  Tenhle turnaj jsme netipovali - je tu kvůli výsledkům, kartě a
                  historii zápasníků.
                </p>
              </div>
            )}

            {!event.is_archive && countableFights.length > 0 && (
              <EventStatusTimeline
                locked={locked}
                completed={event.status === "completed"}
                lockAtIso={event.lock_at}
                eventDateIso={event.event_date}
                tippedCount={countablePredictions.length}
                totalCount={countableFights.length}
                gradedCount={gradedFights.length}
                points={scoredSoFar}
                rank={finalRank}
                participants={participants}
                standings={standingRows}
                currentUserId={userId}
                eventId={eventId}
                actions={
                  !locked && !gated && tippableFightsAsc.length > 0 ? (
                    <TipActionBar
                      tippableFightIds={tippableFightIds}
                      initialUntipped={untippedFightIds}
                      fotnAvailable={fotnOptions.length > 0}
                      initialFotnPicked={Boolean(bonusPrediction?.predicted_fotn_fight_id)}
                    >
                      <FastTipOverlay
                        eventId={eventId}
                        userId={userId}
                        fights={tippableFightsAsc}
                        initialPredictions={fastTipPredictions}
                        initialBoldFightId={boldFightId}
                        fotnFights={fotnOptions}
                        initialFotnFightId={bonusPrediction?.predicted_fotn_fight_id ?? null}
                        tippedCountable={countablePredictions.length}
                        totalCountable={countableFights.length}
                      />
                    </TipActionBar>
                  ) : undefined
                }
                footer={
                  <>
                    {event.payouts_enabled && (
                      <span className="flex items-center gap-1.5">
                        <Wallet className="size-3.5 shrink-0" />
                        {!prepaid
                          ? `Startovné ${event.startovne_czk} Kč · vítěz bere vše · QR po turnaji`
                          : unpaid
                            ? `V banku je zatím ${paidCount * event.startovne_czk} Kč`
                            : `Startovné máš zaplacené · v banku ${paidCount * event.startovne_czk} Kč`}
                      </span>
                    )}
                    {!locked && <WhoHasntTipped eventId={eventId} />}
                  </>
                }
              />
            )}
            {(gated || (revoked && locked)) && (
              <StartovneGate
                eventId={eventId}
                userId={userId}
                account={(startovneAccount as string | null) ?? null}
                message={paymentMessage(eventLabel, profile?.nickname ?? "")}
                stake={event.startovne_czk}
                revoked={revoked}
                locked={locked}
                isTreasurer={profile?.is_superadmin ?? false}
              />
            )}
            {duel && <MyDuel eventId={eventId} duel={duel} rivalTips={rivalTips} />}
            {/* Hned pod odpočtem, protože <aside> je na mobilu `contents` -
                celý tenhle sloupec je tam nad fight cardou, takže je
                sledovačka první věc pod časomírou a ne až kdesi dole. */}
            {event.watch_party_enabled && (
              <WatchParty
                eventId={eventId}
                userId={userId}
                nickname={profile?.nickname ?? "Bez přezdívky"}
                startsAtIso={event.watch_party_starts_at ?? event.lock_at}
                note={event.watch_party_note}
                completed={event.status === "completed"}
              />
            )}

            {!locked && !gated && countableFights.length > 0 && <BoldPickIntro />}

            {locked && event.status !== "completed" && (
              <FightNightLive
                eventId={eventId}
                fights={fights}
                currentUserId={userId}
                nickname={profile?.nickname ?? "Bez přezdívky"}
                showWatcherNames={isSuperadmin}
                predictionByFight={predictionByFight}
                picksByFight={picksByFight}
              />
            )}

            {/* Only while the gala is running: once it's graded the answer is
                in the points and this is just a long list in the way. */}
            {locked && event.status !== "completed" && revealed.length > 0 && (
              <TipsReveal eventId={eventId} fights={revealed} afterRival={rivalTips.length > 0} />
            )}

            {event.status === "completed" && event.payouts_enabled && !prepaid && (
              <EventPayoutPool
                eventId={eventId}
                eventLabel={eventLabel}
                stake={event.startovne_czk}
                currentUserId={userId}
                isSuperadmin={isSuperadmin}
              />
            )}

            {event.status === "completed" && prepaid && finalStandings[0] && !(revoked && locked) && (
              <PrepaidPool
                winner={finalStandings[0]}
                pot={paidCount * event.startovne_czk}
                sentTo={event.payout_sent_to}
                currentUserId={userId}
                adminHref={profile?.is_superadmin ? `/admin/events/${eventId}#startovne` : undefined}
              />
            )}

            <EventComments
              eventId={eventId}
              userId={userId}
              isAdmin={isAdmin}
              beltHolderId={belt?.holderId}
              livePoll={(() => {
                if (!locked || event.status === "completed") return null;
                const next = fights
                  .filter((f) => f.status === "scheduled" && !f.fighter_a.is_tba && !f.fighter_b.is_tba)
                  .sort((a, b) => a.card_order - b.card_order)[0];
                if (!next) return null;
                return {
                  fightId: next.id,
                  fighterAId: next.fighter_a.id,
                  fighterAName: next.fighter_a.name,
                  fighterBId: next.fighter_b.id,
                  fighterBName: next.fighter_b.name,
                };
              })()}
            />
          </div>
        </aside>

        <div className="flex flex-col gap-4 lg:col-start-1 lg:row-start-1 lg:min-w-0">
          {/* From xl the card pairs up - the column is wide enough that a
              single stack of fight cards would just be a lot of empty space
              either side of the fighter names. */}
          <CardViewProvider initialFull={graded && fullCards}>
          <div id="fights" className={cn("flex flex-col xl:grid xl:grid-cols-2 xl:items-start", event.status === "completed" ? "gap-3" : "gap-5")}>
            {fightsWithHeaders.map(({ fight, showSegmentHeader }, cardIndex) => {
              const names = picksByFight.get(fight.id);
              const fighterANames = names?.get(fight.fighter_a.id) ?? [];
              const fighterBNames = names?.get(fight.fighter_b.id) ?? [];
              const total = fighterANames.length + fighterBNames.length;
              return (
                <Fragment key={fight.id}>
                  {(showSegmentHeader || (graded && cardIndex === 0)) && (
                    <div className="-mb-1 flex items-center gap-3 xl:col-span-2">
                      {showSegmentHeader && (
                        <h2
                          id={`segment-${fight.card_segment!}`}
                          className="scroll-mt-[calc(env(safe-area-inset-top)+7rem)] display-type text-3xl leading-tight"
                        >
                          {CARD_SEGMENT_LABELS[fight.card_segment!]}
                        </h2>
                      )}
                      {graded && cardIndex === 0 && fightsWithHeaders.length > 1 && <CardViewToggle />}
                    </div>
                  )}
                  <div
                    id={`fight-${fight.id}`}
                    className={cn("scroll-mt-16 xl:min-w-0", fight.id === headlinerId && "xl:col-span-2")}
                  >
                    <FightSlot
                      fight={fight}
                      headliner={fight.id === headlinerId}
                      prediction={predictionByFight.get(fight.id) ?? null}
                      isBold={boldFightId === fight.id}
                      untipped={event.is_archive ? "never" : "missed"}
                    >
                    <FightTipCard
                      fight={fight}
                      userId={userId}
                      eventId={eventId}
                      initialPrediction={predictionByFight.get(fight.id) ?? null}
                      initialIsBold={boldFightId === fight.id}
                      locked={locked}
                      gated={gated}
                      consensus={total > 0 ? { fighterANames, fighterBNames } : undefined}
                      history={cardExtras.historyByFighter}
                      previousMeeting={cardExtras.previousMeetingByFight[fight.id]}
                      stats={cardExtras.statsByFight[fight.id]}
                      revealIndex={fight.status === "completed" ? 0 : cardIndex}
                    />
                    </FightSlot>
                  </div>
                </Fragment>
              );
            })}
          </div>
          </CardViewProvider>

          {/* FOTN is a bonus meta-pick on top of the fights, so it sits after
              the card - you can't sensibly crown the best fight before you've
              read them. */}
          <h2 className="-mb-1 display-type text-3xl leading-tight">
            {locked ? "Bonus" : "Poslední tip"}
          </h2>
          <div id="fotn" className="scroll-mt-16">
            <FotnPicker
              eventId={eventId}
              userId={userId}
              fights={fotnOptions}
              initialFightId={bonusPrediction?.predicted_fotn_fight_id ?? null}
              initialPoints={bonusPrediction?.points ?? null}
              locked={locked}
              gated={gated}
              actualFight={
                actualFotnFight
                  ? { fighterAName: actualFotnFight.fighter_a.name, fighterBName: actualFotnFight.fighter_b.name }
                  : null
              }
            />
          </div>

          {cancelledFights.length > 0 && (
            <div className="flex flex-col gap-5 xl:grid xl:grid-cols-2 xl:items-start">
              <h2
                id="segment-cancelled"
                className="-mb-1 scroll-mt-[calc(env(safe-area-inset-top)+7rem)] display-type text-3xl leading-tight xl:col-span-2"
              >
                Zrušené zápasy
              </h2>
              {cancelledFights.map((fight) => (
                <div key={fight.id} className="xl:min-w-0">
                  <FightTipCard
                    fight={fight}
                    userId={userId}
                    initialPrediction={predictionByFight.get(fight.id) ?? null}
                    locked={locked}
                    initialIsBold={boldFightId === fight.id}
                    history={cardExtras.historyByFighter}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {gated && <StartovneJump label={revoked ? "Vyřešit startovné" : "Zaplatit startovné"} />}
      {!locked && !gated && <JumpToUntipped fightIds={tippableFightIds} initialUntipped={untippedFightIds} />}
    </>
  );
}
