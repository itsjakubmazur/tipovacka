"use client";

import { useEffect, useState } from "react";
import { Sun } from "lucide-react";
import { cn } from "@/lib/utils";

const KEY = "keep-awake";

/** Keeps the screen on while the gala runs and the phone lies on the table.
 * Off until someone asks for it - it eats the battery - and then remembered. */
export function KeepAwake() {
  const [supported, setSupported] = useState(false);
  const [on, setOn] = useState(false);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- both answers exist only in the browser */
    setSupported("wakeLock" in navigator);
    setOn(localStorage.getItem(KEY) === "1");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (!on || !supported) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    async function acquire() {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) void next.release();
        else lock = next;
      } catch {
        // low-power mode refuses; the screen just behaves as usual
      }
    }
    void acquire();
    // the browser drops the lock whenever the page is hidden
    document.addEventListener("visibilitychange", acquire);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
    };
  }, [on, supported]);

  if (!supported) return null;
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => {
        localStorage.setItem(KEY, on ? "0" : "1");
        setOn(!on);
      }}
      className={cn(
        "hit-area flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium",
        on ? "mat-accent-soft" : "mat-pill"
      )}
    >
      <Sun className="size-3.5" />
      {on ? "Displej nezhasne" : "Nechat displej svítit"}
    </button>
  );
}
