"use client";

import { useEffect, useState } from "react";
import { LogoStrike, LogoWordmark } from "@/components/logo";

/** long enough for the spikes to meet and be seen */
const MIN_VISIBLE_MS = 750;
const SPLIT_MS = 520;

/** Full-screen splash shown on every full document load (first visit,
 * hard refresh, PWA cold start). Server-rendered so it's visible from
 * the very first paint; hidden by React state AFTER hydration - never
 * by direct DOM mutation, which raced hydration and crashed the app
 * ("This page couldn't load"). The CSS splash-failsafe animation hides
 * it even if the JS bundle never loads. Client-side navigations don't
 * re-run this (the root layout persists) - those show loading.tsx. Black in
 * both themes, so it runs straight on from the system's own launch screen.
 *
 * It leaves by breaking in two along the gap between the logo's spikes: the
 * same picture twice, each copy cut to its side of that line, sliding apart. */
export function SplashScreen() {
  const [phase, setPhase] = useState<"visible" | "splitting" | "gone">("visible");

  useEffect(() => {
    const shownAt = Date.now();
    let splitTimer: ReturnType<typeof setTimeout>;
    let goneTimer: ReturnType<typeof setTimeout>;

    function startSplit() {
      const wait = Math.max(0, MIN_VISIBLE_MS - (Date.now() - shownAt));
      splitTimer = setTimeout(() => {
        setPhase("splitting");
        goneTimer = setTimeout(() => setPhase("gone"), SPLIT_MS);
      }, wait);
    }

    if (document.readyState === "complete") {
      startSplit();
    } else {
      window.addEventListener("load", startSplit, { once: true });
    }
    return () => {
      window.removeEventListener("load", startSplit);
      clearTimeout(splitTimer);
      clearTimeout(goneTimer);
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      aria-hidden
      data-splitting={phase === "splitting" || undefined}
      className="splash splash-failsafe fixed inset-0 z-[100] overflow-hidden data-splitting:pointer-events-none"
    >
      {["splash-half splash-top", "splash-half splash-bottom"].map((half) => (
        <div key={half} className={half}>
          {/* the mark sits dead centre, where the line runs */}
          <LogoStrike once className="absolute left-1/2 top-1/2 size-32 -translate-x-1/2 -translate-y-1/2 text-accent" />
          <LogoWordmark className="absolute left-1/2 top-[calc(50%+6rem)] h-8 -translate-x-1/2 text-white" />
        </div>
      ))}
    </div>
  );
}
