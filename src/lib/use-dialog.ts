"use client";

import { useEffect, type RefObject } from "react";

/** What every dialog owes the keyboard: focus moves in and comes back, Tab
 * stays inside, Escape closes, and the page behind does not scroll.
 * `onDismiss` has to be stable, or focus jumps on every render. */
export function useDialog(panelRef: RefObject<HTMLElement | null>, onDismiss: () => void) {
  useEffect(() => {
    // Remember what had focus so we can hand it back when the dialog closes -
    // otherwise keyboard users get dumped at the top of the page.
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const focusables = () =>
      Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      );

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onDismiss();
        return;
      }
      if (e.key !== "Tab") return;
      // Keep Tab focus inside the dialog.
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        panelRef.current?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !panelRef.current?.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";

    // Move focus into the panel on open.
    const initial = focusables()[0] ?? panelRef.current;
    initial?.focus();

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [panelRef, onDismiss]);
}
