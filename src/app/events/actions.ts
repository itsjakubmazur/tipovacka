"use server";

import { cookies } from "next/headers";
import { CARD_VIEW_COOKIE } from "@/lib/card-view";

/** Set from the server because Safari forgets cookies a script made after a
 * week, and there are weeks between two galas. */
export async function setCardView(full: boolean) {
  const cookieStore = await cookies();
  cookieStore.set(CARD_VIEW_COOKIE, full === true ? "full" : "rows", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
