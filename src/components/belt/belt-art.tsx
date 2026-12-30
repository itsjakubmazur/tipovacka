import { useId } from "react";
import { BELT_HEIGHT, BELT_WIDTH, beltDrawing } from "@/lib/belt-drawing";
import { MARK, MARK_SMALL, OCTAGON } from "@/lib/logo";
import { cn } from "@/lib/utils";

/** The garage belt. Drawn, not photographed, so it stays sharp full-screen and
 * in a row. */
export function BeltArt({ className, title }: { className?: string; title?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg
      viewBox={`0 0 ${BELT_WIDTH} ${BELT_HEIGHT}`}
      className={cn("belt-art block", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {beltDrawing(id)}
      {/* light running once across the gold */}
      <clipPath id={`metal${id}`}>
        <path d={MARK} transform="translate(125 3) scale(1.5)" />
        <path d="M120 136H280L291 170H109Z" />
        <path d={MARK_SMALL} transform="translate(57 51) scale(0.6)" />
        <path d={MARK_SMALL} transform="translate(283 51) scale(0.6)" />
      </clipPath>
      <g clipPath={`url(#metal${id})`}>
        <path d="M-70 180L0 -10H34L-36 180Z" fill="#fff" className="belt-sheen" />
      </g>
    </svg>
  );
}

/** The belt as it follows a nickname around the app. */
export function BeltMark({ className }: { className?: string }) {
  return (
    <span title="Drží pás" className={cn("inline-flex shrink-0 align-middle", className)}>
      <svg viewBox="0 0 36 18" className="h-4 w-8" aria-hidden>
        <path d="M0 6 Q18 2 36 6 V12 Q18 16 0 12Z" fill="#3a3430" />
        <path d={OCTAGON} transform="translate(1.5 5.5) scale(0.07)" fill="#c99a00" />
        <path d={OCTAGON} transform="translate(27.5 5.5) scale(0.07)" fill="#c99a00" />
        <path d={OCTAGON} transform="translate(9 0) scale(0.18)" fill="#17130f" />
        <path d={MARK_SMALL} transform="translate(9 0) scale(0.18)" fill="#ffd400" />
      </svg>
      <span className="sr-only">drží pás</span>
    </span>
  );
}
