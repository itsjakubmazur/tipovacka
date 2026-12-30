"use client";

import { useEffect, useState } from "react";

/** The number on the app icon: how many tips are still missing at the gala
 * that is open. Zero clears it. Kept live by the events the tip cards fire;
 * the reminder push sets it too, for a phone where the app stays closed. */
export function AppBadge({
  untippedFightIds,
  fotnMissing,
  lockAtIso,
}: {
  untippedFightIds: string[];
  fotnMissing: boolean;
  /** after this nothing can be tipped any more, so nothing is missing */
  lockAtIso: string | null;
}) {
  const signature = untippedFightIds.join("|");
  const [changes, setChanges] = useState<{
    signature: string;
    tipped: Record<string, boolean>;
    fotn: boolean | null;
  }>({ signature, tipped: {}, fotn: null });

  useEffect(() => {
    function onTip(e: Event) {
      const { fightId, tipped } = (e as CustomEvent<{ fightId: string; tipped: boolean }>).detail;
      setChanges((prev) => ({ ...prev, tipped: { ...prev.tipped, [fightId]: tipped } }));
    }
    function onFotn(e: Event) {
      const { picked } = (e as CustomEvent<{ picked: boolean }>).detail;
      setChanges((prev) => ({ ...prev, fotn: picked }));
    }
    window.addEventListener("tip-state-changed", onTip);
    window.addEventListener("fotn-state-changed", onFotn);
    return () => {
      window.removeEventListener("tip-state-changed", onTip);
      window.removeEventListener("fotn-state-changed", onFotn);
    };
  }, []);

  const untipped = new Set(signature ? signature.split("|") : []);
  for (const [fightId, tipped] of Object.entries(changes.tipped)) {
    if (tipped) untipped.delete(fightId);
    else untipped.add(fightId);
  }
  const missing = untipped.size + ((changes.fotn === null ? fotnMissing : !changes.fotn) ? 1 : 0);

  useEffect(() => {
    // Missing on browsers without the API; rejects without notification
    // permission on iOS. Neither is worth telling anyone about.
    const left = lockAtIso ? Date.parse(lockAtIso) - Date.now() : 0;
    if (missing > 0 && left > 0) navigator.setAppBadge?.(missing).catch(() => {});
    else navigator.clearAppBadge?.().catch(() => {});
    // setTimeout overflows past 24 days; the next visit takes care of those
    if (left <= 0 || left > 2_000_000_000) return;
    const timer = setTimeout(() => navigator.clearAppBadge?.().catch(() => {}), left);
    return () => clearTimeout(timer);
  }, [missing, lockAtIso]);

  return null;
}
