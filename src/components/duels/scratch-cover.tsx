"use client";

import { useEffect, useRef, useState } from "react";
import { MARK, OCTAGON } from "@/lib/logo";
import { cn } from "@/lib/utils";

const BRUSH = 30; // px from the middle of the brush to its side
const COLS = 16;
const ROWS = 8;
const ENOUGH = 0.5; // share of the surface that has to be rubbed off

/** A cover you rub off with a finger. What is under it stays out of reach of
 * screen readers until then - whoever cannot rub has the button next to it. */
export function ScratchCover({
  cleared,
  onCleared,
  children,
}: {
  cleared: boolean;
  onCleared: () => void;
  children: React.ReactNode;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [painted, setPainted] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (cleared || !canvas || !ctx) return;

    const rubbed = new Set<number>();
    let last: { x: number; y: number } | null = null;
    let width = 0;
    let height = 0;

    function paint() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas!.clientWidth;
      height = canvas!.clientHeight;
      canvas!.width = Math.round(width * ratio);
      canvas!.height = Math.round(height * ratio);
      rubbed.clear();
      ctx!.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx!.globalCompositeOperation = "source-over";
      ctx!.fillStyle = "#0a0a0a";
      ctx!.fillRect(0, 0, width, height);
      // the logo pressed into it, row by row
      const mark = new Path2D(MARK);
      const step = 58;
      ctx!.fillStyle = "#262626";
      for (let row = 0; row * step < height + step; row++) {
        for (let col = 0; col * step < width + step; col++) {
          ctx!.save();
          ctx!.translate(col * step - (row % 2 ? step / 2 : 0) + 8, row * step - 12);
          ctx!.scale(0.4, 0.4);
          ctx!.fill(mark, "nonzero");
          ctx!.restore();
        }
      }
      setPainted(true);
    }

    const brush = new Path2D(OCTAGON);
    function stamp(x: number, y: number) {
      ctx!.save();
      ctx!.globalCompositeOperation = "destination-out";
      ctx!.translate(x - BRUSH, y - BRUSH);
      ctx!.scale((BRUSH * 2) / 100, (BRUSH * 2) / 100);
      ctx!.fill(brush);
      ctx!.restore();
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          const dx = ((col + 0.5) / COLS) * width - x;
          const dy = ((row + 0.5) / ROWS) * height - y;
          if (Math.abs(dx) < BRUSH && Math.abs(dy) < BRUSH) rubbed.add(row * COLS + col);
        }
      }
    }

    function at(e: PointerEvent) {
      const box = canvas!.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    }
    function down(e: PointerEvent) {
      canvas!.setPointerCapture(e.pointerId);
      last = at(e);
      stamp(last.x, last.y);
      setTouched(true);
    }
    function move(e: PointerEvent) {
      if (!last) return;
      const to = at(e);
      const steps = Math.max(1, Math.ceil(Math.hypot(to.x - last.x, to.y - last.y) / 3));
      for (let i = 1; i <= steps; i++) {
        stamp(last.x + ((to.x - last.x) * i) / steps, last.y + ((to.y - last.y) * i) / steps);
      }
      last = to;
      if (rubbed.size >= COLS * ROWS * ENOUGH) {
        last = null;
        navigator.vibrate?.(30);
        onCleared();
      }
    }
    const up = () => {
      last = null;
    };

    paint();
    const resize = new ResizeObserver(() => {
      if (canvas.clientWidth !== width || canvas.clientHeight !== height) paint();
    });
    resize.observe(canvas);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
    return () => {
      resize.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, [cleared, onCleared]);

  return (
    // a finger still moving when the cover goes must not select the text
    <div className="relative select-none">
      <div aria-hidden={!cleared} className={cn(!cleared && !painted && "invisible")}>
        {children}
      </div>
      <canvas
        ref={canvasRef}
        aria-hidden
        className={cn(
          // up and down still scrolls the page
          "absolute inset-0 size-full cursor-grab touch-pan-y transition-opacity duration-300 motion-reduce:transition-none",
          !painted && "bg-black",
          cleared && "pointer-events-none opacity-0"
        )}
      />
      {!cleared && (
        <p
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-200 motion-reduce:transition-none",
            touched && "opacity-0"
          )}
        >
          <span className="display-type bg-black px-3 text-2xl leading-[1.5] text-white">Setři prstem</span>
        </p>
      )}
    </div>
  );
}
