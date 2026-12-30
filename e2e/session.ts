import type { APIRequestContext, BrowserContext } from "@playwright/test";

export const MOCK = "http://localhost:54399";
export type GalaState = "draft" | "open" | "live" | "done";

/** Signs the test tipper in the way @supabase/ssr stores a session. */
export async function signIn(context: BrowserContext, request: APIRequestContext, state: GalaState) {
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
