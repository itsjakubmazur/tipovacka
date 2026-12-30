export type SeasonEventStatus = { event_date: string | null; status: string };

/** Has the season's last gala been fully graded?
 *
 * A past year is always over. The running year is over once its latest gala
 * is completed AND that gala was in December - without the month check, any
 * quiet stretch between two galas would crown a champion mid-season. Pass
 * drafts in too: an announced-but-hidden gala still to come keeps the season
 * open. Kept in step with _finished_season in scraper/cron.py. */
export function isSeasonOver(
  season: number,
  events: SeasonEventStatus[],
  now: Date = new Date()
): boolean {
  // UTC on purpose: season_leaderboard derives the season the same way.
  if (season !== now.getUTCFullYear()) return season < now.getUTCFullYear();

  const latest = events
    .filter((e) => e.event_date && new Date(e.event_date).getUTCFullYear() === season)
    .sort((a, b) => Date.parse(b.event_date!) - Date.parse(a.event_date!))[0];
  if (!latest) return false;
  return latest.status === "completed" && new Date(latest.event_date!).getUTCMonth() === 11;
}
