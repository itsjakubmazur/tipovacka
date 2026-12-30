import type { NextRequest } from "next/server";
import { postChatTopics } from "@/lib/data/chat-topics";
import { isSignedByScraper } from "@/lib/signed-request";
import { createCachedClient } from "@/lib/supabase/cached";

// Called by scraper/cron.py on every run. The scheduler starts that directly on
// GitHub and never touches this app, so anything hung on /api/cron-tick would
// not run.
export async function POST(request: NextRequest) {
  if (!isSignedByScraper("chat-topics", request.headers, process.env.SUPABASE_SERVICE_ROLE_KEY)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return Response.json({ posted: await postChatTopics(createCachedClient()) });
  } catch (err) {
    console.error("chat topics failed", err);
    return Response.json({ error: "chat topics failed" }, { status: 500 });
  }
}
