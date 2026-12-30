"use client";

import { useSyncExternalStore } from "react";
import { emojiReady, emojiSpriteStyle } from "@/lib/emoji-mart-init";

let loaded = false;
void emojiReady.then(() => {
  loaded = true;
});
const onLoaded = (notify: () => void) => {
  let cancelled = false;
  void emojiReady.then(() => {
    if (!cancelled) notify();
  });
  return () => {
    cancelled = true;
  };
};

/** Renders a single emoji as an Apple-style image (self-hosted, see
 * emoji-mart-init.ts) instead of plain unicode text - Android's own
 * emoji font is what this is working around, so falling back to native
 * rendering here would defeat the point. Falls back to the raw
 * character if the glyph isn't in emoji-mart's dataset (e.g. an odd
 * custom Unicode sequence).
 *
 * Drawn from the spritesheet rather than a per-emoji <img>: one 4 MB
 * file the browser caches once, instead of 3 667 individual PNGs. */
export function EmojiGlyph({ native, size = 18 }: { native: string; size?: number }) {
  // The server always has the dataset, a phone opening the page not yet:
  // both have to start from the plain character or hydration fails.
  const ready = useSyncExternalStore(onLoaded, () => loaded, () => false);
  const style = ready ? emojiSpriteStyle(native, size) : null;

  if (!style) {
    return (
      <span
        className="inline-flex items-center justify-center align-middle"
        style={{ fontSize: size, lineHeight: 1 }}
      >
        {native}
      </span>
    );
  }

  return (
    <span
      role="img"
      aria-label={native}
      className="inline-flex shrink-0 items-center justify-center align-middle"
      style={style}
    />
  );
}
