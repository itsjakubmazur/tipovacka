"use client";

import { useEffect, useRef } from "react";

/** Lets whatever 3D thing is inside turn after a finger or the mouse. Sets
 * --tilt-x and --tilt-y (-1 to 1) for the CSS to use and goes back to zero when
 * let go. Scrolling the page with a finger on it still works. */
export function Tilt({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const set = (x: number, y: number) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty("--tilt-x", x.toFixed(3));
        el.style.setProperty("--tilt-y", y.toFixed(3));
      });
    };
    const clamp = (n: number) => Math.max(-1, Math.min(1, n));
    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      set(
        clamp(((e.clientX - box.left) / box.width) * 2 - 1),
        clamp(((e.clientY - box.top) / box.height) * 2 - 1)
      );
    };
    const rest = () => set(0, 0);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerdown", move);
    const ends = ["pointerleave", "pointerup", "pointercancel"] as const;
    ends.forEach((name) => el.addEventListener(name, rest));
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerdown", move);
      ends.forEach((name) => el.removeEventListener(name, rest));
    };
  }, []);

  return (
    <div ref={ref} className={className} style={{ touchAction: "pan-y" }}>
      {children}
    </div>
  );
}
