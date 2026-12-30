import { useId } from "react";
import { Tilt } from "@/components/tilt";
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

/** The belt's parts from the back forward, each on its own level. `edge` ones
 * are only there to give the big plate its thickness. */
const LEVELS: { z: number; parts: string[]; edge?: boolean }[] = [
  { z: -7, parts: ["defs", "strap", "stitch"] },
  { z: -5, parts: ["stud-l", "stud-r"] },
  { z: -4, parts: ["back-l", "back-r"] },
  { z: -3.4, parts: ["side-l", "side-r"] },
  ...[-3.2, -2.6, -2, -1.4].map((z) => ({ z, parts: ["back"], edge: true })),
  { z: -0.8, parts: ["back"] },
  { z: 0, parts: ["mark"] },
  { z: 1.6, parts: ["ribbon", "champion"] },
];

/** The same belt with depth: the plates stand off the strap and the whole
 * thing turns after a finger or the mouse. For where it is the main thing on
 * screen; anything small uses BeltArt. */
export function Belt3D({ className, title }: { className?: string; title?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const drawing = beltDrawing(id);
  const box = `0 0 ${BELT_WIDTH} ${BELT_HEIGHT}`;
  return (
    <Tilt className={className}>
      <div
        className="belt-3d belt-art"
        style={{ aspectRatio: `${BELT_WIDTH} / ${BELT_HEIGHT}` }}
        role={title ? "img" : undefined}
        aria-label={title}
        aria-hidden={title ? undefined : true}
      >
        <div className="belt-3d-body">
          {LEVELS.map(({ z, parts, edge }) => (
            <svg
              key={z}
              viewBox={box}
              shapeRendering="geometricPrecision"
              className={cn("belt-3d-level", edge && "belt-3d-edge")}
              style={{ transform: `translateZ(${z}cqw)` }}
            >
              {drawing.filter((part) => parts.includes(String(part.key)))}
            </svg>
          ))}
          <svg viewBox={box} className="belt-3d-level" style={{ transform: "translateZ(0.1cqw)" }}>
            <clipPath id={`metal${id}`}>
              <path d={MARK} transform="translate(125 3) scale(1.5)" />
            </clipPath>
            {/* soft at both edges, the way polished metal takes the light */}
            <linearGradient id={`light${id}`}>
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.5" stopColor="#fffbe6" stopOpacity="0.8" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <g clipPath={`url(#metal${id})`}>
              <g className="belt-3d-glint">
                <rect x="166" y="-10" width="130" height="190" transform="skewX(-20)" fill={`url(#light${id})`} />
              </g>
              <g className="belt-sheen">
                <rect x="-64" y="-10" width="94" height="190" transform="skewX(-20)" fill={`url(#light${id})`} />
              </g>
            </g>
          </svg>
        </div>
      </div>
    </Tilt>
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
