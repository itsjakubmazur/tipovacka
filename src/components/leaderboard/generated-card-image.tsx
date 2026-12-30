"use client";

import { useState } from "react";
import { LogoStrike } from "@/components/logo";
import { cn } from "@/lib/utils";

/** Wrapper for the on-the-fly generated share PNGs (result card,
 * podium). Rendering them takes a couple of seconds server-side, so a
 * moving logo fills the reserved space until the image arrives -
 * otherwise the card area just sits blank and looks broken. */
export function GeneratedCardImage({
  src,
  alt,
  aspect = "aspect-square",
}: {
  src: string;
  alt: string;
  /** the generated PNG's own ratio - Wrapped's card is a portrait story */
  aspect?: string;
}) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div
      className={cn(
        "relative w-full max-w-md overflow-hidden bg-black",
        aspect
      )}
    >
      {!loaded && (
        // Always black, like the picture it stands in for.
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black">
          <LogoStrike className="size-16 text-accent" />
          <span className="text-sm text-neutral-400">Kreslím obrázek…</span>
        </div>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        width={1080}
        height={1080}
        onLoad={() => setLoaded(true)}
        className={cn("relative w-full", loaded ? "slant-wipe" : "opacity-0")}
      />
    </div>
  );
}
