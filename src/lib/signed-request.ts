import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_AGE_SECONDS = 300;

/** Checks a call from the scraper (`post_chat_topics` in scraper/cron.py),
 * signed with the Supabase service key both sides already hold. */
export function isSignedByScraper(purpose: string, headers: Headers, key: string | undefined, now = Date.now()): boolean {
  const stamp = headers.get("X-Timestamp") ?? "";
  const signature = Buffer.from(headers.get("X-Signature") ?? "");
  if (!key || !/^\d+$/.test(stamp) || Math.abs(now / 1000 - Number(stamp)) > MAX_AGE_SECONDS) return false;
  const expected = Buffer.from(createHmac("sha256", key).update(`${purpose}:${stamp}`).digest("hex"));
  return signature.length === expected.length && timingSafeEqual(signature, expected);
}
