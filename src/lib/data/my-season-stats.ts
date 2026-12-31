import { cache } from "react";
import { loadSeasonStats } from "@/lib/season-stats";
import { createClient } from "@/lib/supabase/server";

/** One tipper's season, worked out once per page however many parts of it ask. */
export const getMySeasonStats = cache(async (userId: string, season: number) =>
  loadSeasonStats(await createClient(), userId, season)
);
