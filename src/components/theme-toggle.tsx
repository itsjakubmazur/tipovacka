"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { ready: Promise<void> };
};

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- next-themes hydration guard, no external state to sync from
    setMounted(true);
  }, []);

  // Reserve the same footprint before mount so the header doesn't jump.
  if (!mounted) return <span className="size-10" aria-hidden />;

  const isDark = resolvedTheme === "dark";
  const next = isDark ? "light" : "dark";
  const description = isDark ? "Přepnout na světlý režim" : "Přepnout na tmavý režim";

  function toggle() {
    const doc = document as ViewTransitionDocument;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // No View Transitions (older Safari/Firefox) or the viewer asked for less
    // motion: just switch.
    if (!doc.startViewTransition || reduceMotion) {
      setTheme(next);
      return;
    }

    // Wipe the new theme in as a circle growing out of the button.
    const rect = buttonRef.current?.getBoundingClientRect();
    const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
    const y = rect ? rect.top + rect.height / 2 : 0;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = doc.startViewTransition(() => {
      // startViewTransition snapshots the DOM when this callback returns, so
      // the theme class has to be applied synchronously.
      flushSync(() => setTheme(next));
    });

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
        },
        {
          duration: 620,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          pseudoElement: "::view-transition-new(root)",
        }
      );
    });
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={toggle}
      aria-label={description}
      title={description}
      className={cn(
        "flex size-10 items-center justify-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent",
        className
      )}
    >
      {isDark ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </button>
  );
}
