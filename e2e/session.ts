import type { APIRequestContext, BrowserContext } from "@playwright/test";

export const MOCK = "http://localhost:54399";
export type GalaState = "draft" | "open" | "unpaid" | "revoked" | "live" | "done";

/** Signs the test tipper in the way @supabase/ssr stores a session. The startovné
 * announcement would sit over every page, so it is off unless asked for. */
export async function signIn(
  context: BrowserContext,
  request: APIRequestContext,
  state: GalaState,
  { announcement = false } = {}
) {
  if (!announcement) await context.addInitScript(() => localStorage.setItem("startovne-predem-hidden", "1"));
  const { event } = await (await request.post(`${MOCK}/__state`, { data: { state } })).json();
  const session = await (await request.get(`${MOCK}/__session`)).text();
  await context.addCookies([
    {
      name: "sb-localhost-auth-token",
      value: `base64-${Buffer.from(session).toString("base64url")}`,
      domain: "localhost",
      path: "/",
    },
  ]);
  return event as string;
}
