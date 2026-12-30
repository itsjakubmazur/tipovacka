"use client";

import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Scale, X } from "lucide-react";

/** Rides above the bottom nav once two people are picked. In a portal because
 * a sticky last child of the list has nowhere to stick to. */
export function CompareBar({ names, href, onClear }: { names: string[]; href: string; onClear: () => void }) {
  const router = useRouter();
  if (names.length !== 2 || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+6rem)] z-40 flex justify-center px-4 md:bottom-6">
      <div className="mat-accent animate-row-in flex max-w-full items-center gap-2 rounded-full border py-1.5 pl-4 pr-1.5">
        <span className="min-w-0 truncate text-sm font-semibold">{names.join(" vs ")}</span>
        <button
          type="button"
          onClick={() => router.push(href)}
          className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-black/85 px-4 text-sm font-semibold text-white transition-transform duration-150 active:scale-95 motion-reduce:transition-none"
        >
          <Scale className="size-4" />
          Porovnat
        </button>
        <button
          type="button"
          onClick={onClear}
          aria-label="Zrušit výběr"
          className="flex size-10 shrink-0 items-center justify-center rounded-full text-black/70 transition-colors hover:bg-black/10 hover:text-black"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>,
    document.body
  );
}
