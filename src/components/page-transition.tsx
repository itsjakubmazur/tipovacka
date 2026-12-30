"use client";

import { usePathname } from "next/navigation";

/** Fades the page content in on every route change.
 *
 * Keyed by pathname, not by search params: switching galas on the leaderboard
 * or filtering a list stays put (those have their own, more specific motion).
 * Opacity only and short, so it never fights the one element that does travel
 * between pages, the poster (see PosterTransition). */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="animate-page-in">
      {children}
    </div>
  );
}
