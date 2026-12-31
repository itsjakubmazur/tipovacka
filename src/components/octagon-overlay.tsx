"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "@/lib/use-dialog";

export type Point = { x: number; y: number };

/** Where a click happened. A keyboard press has no place of its own, so it
 * starts from the middle of the button. */
export function clickPoint(e: React.MouseEvent<HTMLElement>): Point {
  if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY };
  const box = e.currentTarget.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

const CloseContext = createContext<() => void>(() => {});

/** Inside an overlay: plays the closing, then takes it away. */
export const useCloseOverlay = () => useContext(CloseContext);

/** half of a side, measured against the distance from the middle to it */
const SIDE = Math.SQRT2 - 1;

function octagon({ x, y }: Point, r: number): string {
  const s = r * SIDE;
  const corners = [[-s, -r], [s, -r], [r, -s], [r, s], [s, r], [-s, r], [-r, s], [-r, -s]];
  return `polygon(${corners.map(([dx, dy]) => `${(x + dx).toFixed(1)}px ${(y + dy).toFixed(1)}px`).join(", ")})`;
}

/** A full-screen dialog that opens as the logo's octagon growing out of the
 * place you tapped, and closes back into it. */
export function OctagonOverlay({
  from,
  label,
  onClose,
  children,
}: {
  from: Point;
  label: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ringRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closing = useRef(false);

  const play = useCallback(
    (direction: "normal" | "reverse") => {
      const reach = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));
      const frames = { clipPath: [octagon(from, 0), octagon(from, reach)] };
      const opening = direction === "normal";
      const timing = { duration: opening ? 560 : 320, easing: "cubic-bezier(0.4, 0, 0.2, 1)", direction, fill: "both" as const };
      // an octagon in the logo's own colour runs ahead: the ring around the opening
      return [
        ringRef.current!.animate(frames, { ...timing, delay: opening ? 0 : 25 }),
        panelRef.current!.animate(frames, { ...timing, delay: opening ? 25 : 0 }),
      ];
    },
    [from]
  );

  useLayoutEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animations = play("normal");
    // once open it must not stay clipped to a window size that can change
    Promise.all(animations.map((a) => a.finished)).then(() => animations.forEach((a) => a.cancel())).catch(() => {});
    return () => animations.forEach((a) => a.cancel());
  }, [play]);

  const close = useCallback(() => {
    if (closing.current) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return onClose();
    closing.current = true;
    const [ring] = play("reverse");
    ring.finished.then(onClose, onClose);
  }, [play, onClose]);

  useDialog(panelRef, close);

  return createPortal(
    <div className="fixed inset-0 z-50">
      <div ref={ringRef} aria-hidden className="absolute inset-0 bg-black dark:bg-accent" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className="absolute inset-0 overflow-y-auto overscroll-contain bg-background outline-none"
      >
        <CloseContext value={close}>{children}</CloseContext>
      </div>
    </div>,
    document.body
  );
}
