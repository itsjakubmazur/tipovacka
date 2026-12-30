"use client";

import { useEffect, useState } from "react";

/** The strip at the bottom of a phone screen the kecárna bubble floats in: from
 * just under it (`bottom-24` less a little air) to just over it. */
const STRIP_BOTTOM = 88;
const STRIP_TOP = 152;

/** True while the element with this id is behind the floating bubble. For the
 * few cards that have to be fully visible and tappable, like the payment QR,
 * which no banking app can read with a corner covered. */
export function useBubbleBlocked(elementId: string): boolean {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const element = document.getElementById(elementId);
    if (!element) return;

    let observer: IntersectionObserver | undefined;
    const observe = () => {
      observer?.disconnect();
      observer = new IntersectionObserver(([entry]) => setBlocked(entry.isIntersecting), {
        rootMargin: `${STRIP_TOP - window.innerHeight}px 0px -${STRIP_BOTTOM}px 0px`,
      });
      observer.observe(element);
    };
    observe();
    // the margin is measured from the top, so it moves with the screen height
    window.addEventListener("resize", observe);
    return () => {
      window.removeEventListener("resize", observe);
      observer?.disconnect();
    };
  }, [elementId]);

  return blocked;
}
