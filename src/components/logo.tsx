import {
  MARK,
  MARK_RING,
  MARK_RING_SMALL,
  MARK_SMALL,
  SPIKE,
  SPIKE_ANGLE,
  SPIKE_SMALL,
  WORDMARK,
} from "@/lib/logo";
import { cn } from "@/lib/utils";

const SPIKE_ANGLES = [SPIKE_ANGLE, SPIKE_ANGLE + 180];

/** The mark on its own, in the current text colour. `small` has wider gaps and
 * is the one to use under about 40px. */
export function LogoMark({ className, small = false }: { className?: string; small?: boolean }) {
  return (
    <svg viewBox="0 0 100 100" className={cn("block shrink-0", className)} fill="currentColor" aria-hidden>
      <path d={small ? MARK_SMALL : MARK} />
    </svg>
  );
}

/** OKTAGON GARÁŽ with the mark as the second O. Size it by height; the first
 * word takes the text colour, the second one is yellow unless told otherwise.
 * `animated` lets the spikes grow out of the ring once, and again whenever the
 * `.logo-link` around it is hovered. */
export function LogoWordmark({
  className,
  accentClassName = "text-accent",
  animated = false,
}: {
  className?: string;
  accentClassName?: string;
  animated?: boolean;
}) {
  const { width, height, white, accent, mark } = WORDMARK;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn("block w-auto shrink-0", className)}
      fill="currentColor"
      role="img"
      aria-label="OKTAGON GARÁŽ"
    >
      <path d={white} />
      <g transform={`translate(${mark.x} ${mark.y}) scale(${mark.scale})`}>
        {animated ? (
          <>
            <path d={MARK_RING_SMALL} />
            {SPIKE_ANGLES.map((angle) => (
              <g key={angle} transform={`rotate(${angle} 50 50)`}>
                <path d={SPIKE_SMALL} className="logo-grow" />
              </g>
            ))}
          </>
        ) : (
          <path d={MARK_SMALL} />
        )}
      </g>
      <path d={accent} className={accentClassName} fill="currentColor" />
    </svg>
  );
}

/** The mark in motion: the spikes shoot out of the ring and meet. Over and over
 * while something loads, or a single time with `once`. Stands still, complete,
 * for anyone who asked for less motion. */
export function LogoStrike({ className, once = false }: { className?: string; once?: boolean }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={cn("logo-cut block shrink-0", className)}
      fill="currentColor"
      aria-hidden
    >
      <path d={MARK_RING} />
      {SPIKE_ANGLES.map((angle) => (
        <g key={angle} transform={`rotate(${angle} 50 50)`}>
          <path d={SPIKE} className={once ? "logo-strike" : "logo-loop"} />
        </g>
      ))}
    </svg>
  );
}
