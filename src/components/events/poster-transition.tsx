/// <reference types="react/canary" />
import { ViewTransition } from "react";

/** Ties a gala's poster in the listing to the same poster on its detail, so
 * the tapped one grows into the header (timing: `.poster` in globals.css).
 * Browsers without View Transitions just get the page. */
export function PosterTransition({ eventId, children }: { eventId: string; children: React.ReactNode }) {
  return (
    <ViewTransition name={`poster-${eventId}`} share="poster" default="none">
      {children}
    </ViewTransition>
  );
}
