"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wallet, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const DISMISSED_KEY = "bank-account-prompt-dismissed";

/** Nudges anyone without a bank account set to add one - relevant to
 * everyone since anyone could win a future startovné pool. Dismissal
 * is permanent (same pattern as PushPromptBanner); the moment it
 * actually matters (you just won a pool with no account), the scraper
 * sends a direct push instead of relying on this banner. */
export function BankAccountPromptBanner() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (localStorage.getItem(DISMISSED_KEY)) return;
    // one request at a time: notifications are asked for first
    if ("Notification" in window && Notification.permission === "default" && !localStorage.getItem("push-prompt-dismissed")) return;

    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user || cancelled) return;

      const { data: account } = await supabase
        .from("profile_bank_accounts")
        .select("bank_account")
        .eq("user_id", userData.user.id)
        .maybeSingle();
      if (cancelled) return;

      if (!account?.bank_account) setVisible(true);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, "1");
    setVisible(false);
  }

  // the kecárna fills the screen exactly; a strip above it would push the line
  // you write into under the bottom bar
  if (!visible || pathname === "/kecarna") return null;

  return (
    <div className="flex items-center justify-between gap-2 bg-raised pl-4 text-sm font-medium">
      <Link href="/profile" className="flex min-h-12 flex-1 items-center gap-2.5" onClick={dismiss}>
        <Wallet className="size-4 shrink-0 text-yellow-700 dark:text-accent" />
        Doplň si číslo účtu, ať ti má kam přijít výhra
      </Link>
      <button type="button" onClick={dismiss} aria-label="Zavřít" className="flex size-12 items-center justify-center">
        <X className="size-4" />
      </button>
    </div>
  );
}
