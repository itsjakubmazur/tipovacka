import { Fragment } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEventsListShared, type EventsListRow } from "@/lib/data/events-list";
import { getMyDuel } from "@/lib/data/rivalry";
import { TeaserEventCard } from "@/components/events/teaser-event-card";
import { WelcomeCard } from "@/components/events/welcome-card";
import { EventCard, eventLabel } from "@/components/events/event-card";
import { SeasonPicker } from "@/components/events/season-picker";
import { cn } from "@/lib/utils";
import { cardOpensAtIso } from "@/lib/time";
import { VIEW_MODE_COOKIE } from "@/lib/view-mode";
import { PageHeading } from "@/components/ui/page-heading";

const RECENT_SEASONS = 3;

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ sezona?: string }>;
}) {
  const supabase = await createClient();
  const { sezona } = await searchParams;

  // Every gala plus its fight count is identical for every viewer - served
  // from the cached shell in parallel with auth, rather than waiting on it.
  // Drafts are included here and filtered per-viewer below (showDrafts).
  const [{ data: userData }, { events, fightCounts }] = await Promise.all([
    supabase.auth.getUser(),
    getEventsListShared(),
  ]);
  const user = userData.user;
  if (!user) {
    redirect("/login");
  }

  let showDrafts = false;
  const { data: profile } = await supabase
    .from("profiles")
    .select("is_superadmin")
    .eq("id", user.id)
    .single();
  if (profile?.is_superadmin) {
    const cookieStore = await cookies();
    showDrafts = cookieStore.get(VIEW_MODE_COOKIE)?.value === "admin";
  }

  // Counted in the database, one row per gala. Doing it here in JS meant
  // fetching every fight ever imported plus every prediction the viewer has
  // made, which PostgREST truncates at 1000 rows - around the 90th gala the
  // counters would have started silently under-reporting.
  const { data: tipCounts } = await supabase
    .from("event_user_tip_counts")
    .select("event_id, tipped")
    .eq("user_id", user.id);

  const fightCountByEvent = new Map(fightCounts.map((r) => [r.event_id, r.fight_count]));
  const predictionCountByEvent = new Map(
    (tipCounts ?? []).map((r) => [r.event_id as string, r.tipped as number])
  );

  // The two galas a tapper most likely opens - prefetched in full (data
  // and all) so opening them feels instant, while every other card
  // keeps only Next's cheap default prefetch. (1) the current/next one
  // to tip - live gala, else soonest upcoming, else most recent; and
  // (2) the most recently evaluated gala, whose detail is the heaviest
  // (it also renders the startovné pool). At most two, so this stays two
  // extra renders, not one per card.
  const now = new Date();

  // One listing, one season at a time. Eleven years of OKTAGON in a single
  // scroll is unusable, and seasons are how the leaderboard already talks
  // about time - same control, same vocabulary.
  const seasonOf = (iso: string) => new Date(iso).getFullYear();
  const seasons = Array.from(new Set((events ?? []).map((e) => seasonOf(e.event_date)))).sort(
    (a, b) => b - a
  );
  const requested = sezona ? Number(sezona) : NaN;
  const explicit = seasons.includes(requested);
  // Prefetch targets are only the real, tappable cards - never a draft
  // (its detail 404s for tippers), so compute over the published set.
  // The archive never leads: it has no tipping state to be current about.
  const published = (events ?? []).filter((e) => e.status !== "draft" && !e.is_archive);
  const liveEvent = published.find(
    (e) => e.status !== "completed" && e.lock_at && new Date(e.lock_at) <= now
  );
  const upcomingEvent = published
    .filter((e) => new Date(e.event_date) > now)
    .sort((a, b) => new Date(a.event_date).getTime() - new Date(b.event_date).getTime())[0];
  const primaryEventId = liveEvent?.id ?? upcomingEvent?.id ?? published[0]?.id ?? null;
  // events are sorted event_date desc, so the first completed is the latest
  const lastCompletedId = published.find((e) => e.status === "completed")?.id ?? null;
  const prefetchIds = new Set([primaryEventId, lastCompletedId].filter(Boolean));

  // The teaser for the next gala appears the moment the previous one is
  // evaluated - i.e. as soon as there's no gala currently being tipped or
  // running (every non-draft event is completed). We tease only the
  // soonest such draft, until its card opens (3 days before, when the
  // scraper flips it to "upcoming" and it becomes a normal card).
  const activeGalaExists = (events ?? []).some(
    (e) => e.status !== "draft" && e.status !== "completed" && !e.is_archive
  );
  const teaserDraft = activeGalaExists
    ? null
    : (events ?? [])
        .filter(
          (e) =>
            e.status === "draft" &&
            !e.is_archive &&
            e.event_date &&
            now.getTime() < new Date(cardOpensAtIso(e.event_date)).getTime()
        )
        .sort((a, b) => new Date(a.event_date).getTime() - new Date(b.event_date).getTime())[0] ?? null;

  // Without a year in the URL the page opens on the latest season that has a
  // gala to show. The calendar year is no guide: between seasons it is either
  // over or holds nothing but drafts.
  const season = explicit
    ? requested
    : published[0]
      ? seasonOf(published[0].event_date)
      : seasons[0] ?? now.getFullYear();

  // The next gala leads the page even when it belongs to the season after -
  // unless someone asked for a particular year.
  const lead = !explicit && teaserDraft ? teaserDraft : null;

  // Drafty vidí jen admin v admin-view (plus ten jeden v teaser okně). Archiv
  // až za tipovanými: v prvním roce se obojí v datech prolíná a předěl by
  // jinak spadl doprostřed.
  const visible = (events ?? [])
    .filter((e) => seasonOf(e.event_date) === season && e.id !== lead?.id)
    .filter((e) => e.status !== "draft" || showDrafts || e.id === teaserDraft?.id)
    .sort((a, b) => Number(a.is_archive) - Number(b.is_archive));

  const duel = teaserDraft ? await getMyDuel(teaserDraft.id, user.id) : null;
  const teaser = (event: EventsListRow, isLead: boolean) => (
    <TeaserEventCard
      key={event.id}
      title={eventLabel(event)}
      subtitle={event.subtitle}
      location={event.location}
      eventDateIso={event.event_date}
      openAtIso={cardOpensAtIso(event.event_date)}
      imageUrl={event.image_url}
      href={showDrafts ? `/events/${event.id}` : undefined}
      lead={isLead}
    >
      {isLead && duel && (
        <p className="border-t border-black/10 pt-3 text-sm dark:border-white/10">
          V souboji tě čeká <strong className="text-yellow-700 dark:text-accent">{duel.nickB}</strong>
        </p>
      )}
    </TeaserEventCard>
  );

  return (
    <div className="flex flex-col gap-4 px-4 py-8">
      <PageHeading>Galavečery</PageHeading>

      <WelcomeCard />

      {lead && teaser(lead, true)}

      <div className={cn("flex flex-wrap items-center justify-between gap-3", lead && "mt-4")}>
        {seasons.length > 1 && (
          <SeasonPicker
            season={season}
            recent={seasons.slice(0, RECENT_SEASONS)}
            older={seasons.slice(RECENT_SEASONS)}
          />
        )}
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {visible.length} {visible.length === 1 ? "galavečer" : visible.length <= 4 && visible.length > 0 ? "galavečery" : "galavečerů"}
        </p>
      </div>

      {visible.length === 0 && (
        <div className="mat-surface rounded-xl border p-6 text-center text-neutral-600 dark:text-neutral-400">
          Žádné galavečery zatím nejsou.
        </div>
      )}

      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-3 lg:gap-4">
        {visible.map((event, index) => {
          if (event.status === "draft") return teaser(event, false);
          const locked = event.lock_at ? new Date(event.lock_at) <= now : false;
          const startsArchive = event.is_archive && !visible[index - 1]?.is_archive;
          return (
            <Fragment key={event.id}>
              {startsArchive && (
                <h2 className="mt-4 text-lg font-semibold lg:col-span-3">
                  Archiv OKTAGONU{" "}
                  <span className="text-sm font-normal text-neutral-600 dark:text-neutral-400">
                    · tyhle turnaje jsme netipovali
                  </span>
                </h2>
              )}
              <EventCard
                event={event}
                status={event.is_archive ? "archive" : event.status === "completed" ? "completed" : locked ? "locked" : "upcoming"}
                lead={!lead && event.id === primaryEventId}
                prefetch={prefetchIds.has(event.id)}
                tipped={predictionCountByEvent.get(event.id) ?? 0}
                total={fightCountByEvent.get(event.id) ?? 0}
              />
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
