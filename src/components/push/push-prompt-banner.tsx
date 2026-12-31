"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Bell, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { subscribeToPush } from "@/lib/push";

const DISMISSED_KEY = "push-prompt-dismissed";

export function PushPromptBanner() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    if (localStorage.getItem(DISMISSED_KEY)) return;
    if (Notification.permission !== "default") return;

    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user || cancelled) return;

      const registration = await navigator.serviceWorker.getRegistration();
      const existing = await registration?.pushManager.getSubscription();
      if (existing || cancelled) return;

      setUserId(data.user.id);
      setVisible(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, "1");
    setVisible(false);
  }

  async function enable() {
    if (!userId) return;
    setLoading(true);
    setError(null);
    const result = await subscribeToPush(userId);
    setLoading(false);
    if (result.success) {
      dismiss();
    } else {
      setError(result.error);
    }
  }

  // the kecárna fills the screen exactly; a strip above it would push the line
  // you write into under the bottom bar
  if (!visible || pathname === "/kecarna") return null;

  // Only about notifications now. The install half of this sentence moved to
  // the install card, which detects the actual platform and gives it real
  // steps - this strip was telling iOS and Android the same thing and could
  // not act on either. (It never showed on a non-installed iPhone anyway:
  // iOS exposes PushManager only inside an installed web app, so the advice
  // was addressed to people who could not see it.)
  return (
    <div className="flex items-center justify-between gap-2 bg-raised pl-4 text-sm font-medium">
      <button
        type="button"
        onClick={enable}
        disabled={loading}
        className="flex min-h-12 flex-1 items-center gap-2.5 text-left disabled:opacity-70"
      >
        <Bell className="size-4 shrink-0 text-yellow-700 dark:text-accent" />
        {loading
          ? "Zapínám upozornění…"
          : "Zapni si upozornění na uzávěrky tipů"}
      </button>
      <div className="flex items-center">
        {error && <span className="text-red-700 dark:text-red-300">{error}</span>}
        <button type="button" onClick={dismiss} aria-label="Zavřít" className="flex size-12 items-center justify-center">
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
