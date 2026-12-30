"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { BeltArt } from "@/components/belt/belt-art";
import { Confetti } from "@/components/confetti";

const KEY = "belt-seen";

/** The handover, full screen, once per phone and change of the belt: the old
 * holder fades back, the belt crosses over, the new name lands. */
export function BeltCeremony({
  stamp,
  holder,
  previous,
  label,
  defenses,
  isMe,
}: {
  /** changes whenever the belt is won or defended */
  stamp: string;
  holder: string;
  previous: string | null;
  label: string;
  defenses: number;
  isMe: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  // Wrapped is its own show, and admins are there to work
  const elsewhere = pathname.startsWith("/wrapped") || pathname.startsWith("/admin");

  useEffect(() => {
    if (elsewhere) return;
    try {
      if (localStorage.getItem(KEY) === stamp) return;
    } catch {
      return; // nowhere to remember it, so it would play on every page
    }
    // after the splash screen has cleared
    const timer = setTimeout(() => setOpen(true), 1200);
    return () => clearTimeout(timer);
  }, [stamp, elsewhere]);

  useEffect(() => {
    if (!open) return;
    localStorage.setItem(KEY, stamp);
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, stamp]);

  if (!open) return null;
  const defended = defenses > 0;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={defended ? `${holder} obhájil pás` : `Pás má nového držitele: ${holder}`}
      onClick={() => setOpen(false)}
      className="belt-stage fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden px-6 text-center text-white"
    >
      {isMe && <Confetti durationMs={3600} />}
      <div aria-hidden className="belt-light" />
      <p className="belt-line relative text-base font-medium text-white/80">
        {defended ? `${label}, a pořád ho má` : previous ? "Pás mění majitele" : "První držitel pásu"}
      </p>
      {previous && !defended && (
        <p className="belt-previous display-type relative mt-3 text-3xl">{previous}</p>
      )}
      <BeltArt className="belt-travel relative mt-6 w-full max-w-md" />
      <p className="belt-name display-type relative mt-6 max-w-full break-words text-6xl leading-none text-accent sm:text-8xl">
        {holder}
      </p>
      <p className="belt-after relative mt-4 text-base text-white/80">
        {defended
          ? `${defenses}. obhajoba v řadě`
          : isMe
            ? `${label}. Je tvůj. Teď ho obhaj.`
            : `${label}. Kdo mu ho příště vezme?`}
      </p>
      <button
        ref={closeRef}
        type="button"
        className="belt-after mat-accent relative mt-8 min-h-11 rounded-full border px-6 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        Pokračovat
      </button>
    </div>,
    document.body
  );
}
