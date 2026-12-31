import { createClient } from "@/lib/supabase/server";
import { getFighterProfile } from "@/lib/data/fighter-profile";

/** One fighter with his whole history and career numbers, for the fight detail
 * that opens over a card. Same cached profile as /fighters/[id]. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const [{ data }, { id }] = await Promise.all([supabase.auth.getUser(), params]);
  if (!data.user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const profile = await getFighterProfile(id);
  if (!profile) return Response.json({ error: "not found" }, { status: 404 });
  return Response.json(profile, { headers: { "Cache-Control": "private, no-store" } });
}
