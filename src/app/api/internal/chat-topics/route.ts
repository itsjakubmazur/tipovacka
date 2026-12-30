import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { postChatTopics } from "@/lib/data/chat-topics";
import { syncDuelPoints } from "@/lib/data/duel-points";
import { isSignedByScraper } from "@/lib/signed-request";
import { createCachedClient } from "@/lib/supabase/cached";

// Called by scraper/cron.py on every run: what the app itself has to write down
// - its topics in the kecárna and the season bonus for duels. The scheduler
// starts the scraper directly on GitHub and never touches this app, so anything
// hung on /api/cron-tick would not run.
export async function POST(request: NextRequest) {
  if (!isSignedByScraper("chat-topics", request.headers, process.env.SUPABASE_SERVICE_ROLE_KEY)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const db = createCachedClient();
  // neither may take the other down
  const [topics, duels] = await Promise.allSettled([postChatTopics(db), syncDuelPoints(db)]);
  if (duels.status === "fulfilled" && duels.value > 0) {
    revalidateTag("leaderboard-global", { expire: 0 });
    revalidateTag("hall-of-fame", { expire: 0 });
  }
  const failed = [topics, duels].filter((r) => r.status === "rejected");
  for (const { reason } of failed) console.error("internal tick failed", reason);
  return Response.json(
    {
      posted: topics.status === "fulfilled" ? topics.value : "failed",
      duelPoints: duels.status === "fulfilled" ? duels.value : "failed",
    },
    { status: failed.length ? 500 : 200 }
  );
}
