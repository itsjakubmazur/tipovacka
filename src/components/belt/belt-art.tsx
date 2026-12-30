import { useId } from "react";
import { cn } from "@/lib/utils";

const octagon = (cx: number, cy: number, r: number) =>
  Array.from({ length: 8 }, (_, i) => {
    const angle = Math.PI / 8 + (i * Math.PI) / 4;
    return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
  }).join(" ");

/** The garage belt: a leather strap, an octagon in the middle, two plates a
 * side. Drawn, not photographed, so it stays sharp full-screen and in a row. */
export function BeltArt({ className, title }: { className?: string; title?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const gold = `url(#gold${id})`;
  const rim = `url(#rim${id})`;
  return (
    <svg viewBox="0 0 400 160" className={cn("block", className)} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <linearGradient id={`gold${id}`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.35" stopColor="#ffd400" />
          <stop offset="0.7" stopColor="#c99a00" />
          <stop offset="1" stopColor="#8a6500" />
        </linearGradient>
        <linearGradient id={`rim${id}`} x1="0" y1="1" x2="0.35" y2="0">
          <stop offset="0" stopColor="#ffe680" />
          <stop offset="0.5" stopColor="#a87d00" />
          <stop offset="1" stopColor="#fff3b0" />
        </linearGradient>
        <linearGradient id={`strap${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3430" />
          <stop offset="0.5" stopColor="#1d1916" />
          <stop offset="1" stopColor="#0e0c0a" />
        </linearGradient>
      </defs>
      <path d="M4 58 Q200 26 396 58 L396 106 Q200 138 4 106 Z" fill={`url(#strap${id})`} />
      <path d="M8 64 Q200 33 392 64 M8 100 Q200 131 392 100" fill="none" stroke="#a87d00" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.7" />
      {[46, 354].map((x) => (
        <polygon key={x} points={octagon(x, 82, 21)} fill={gold} stroke={rim} strokeWidth="3" />
      ))}
      {[104, 296].map((x) => (
        <g key={x}>
          <polygon points={octagon(x, 81, 31)} fill={gold} stroke={rim} strokeWidth="4" />
          <polygon points={octagon(x, 81, 19)} fill="#1d1916" stroke="#ffe680" strokeWidth="1.5" />
          <path d={`M${x} 69 l3.6 7.6 8.4 1 -6.2 5.7 1.6 8.3 -7.4 -4.1 -7.4 4.1 1.6 -8.3 -6.2 -5.7 8.4 -1z`} fill={gold} />
        </g>
      ))}
      <polygon points={octagon(200, 80, 74)} fill={gold} stroke={rim} strokeWidth="6" />
      <polygon points={octagon(200, 80, 57)} fill="#1d1916" stroke="#ffe680" strokeWidth="2" />
      <text x="200" y="76" textAnchor="middle" className="display-type" fontSize="27" fill="#ffd400">GARÁŽ</text>
      <text x="200" y="102" textAnchor="middle" className="display-type" fontSize="19" fill="#fff3b0">ŠAMPION</text>
    </svg>
  );
}

/** The belt as it follows a nickname around the app. */
export function BeltMark({ className }: { className?: string }) {
  return (
    <span title="Drží pás" className={cn("inline-flex shrink-0 align-middle", className)}>
      <svg viewBox="0 0 34 18" className="h-3.5 w-[1.65rem]" aria-hidden>
        <path d="M0 6 Q17 2 34 6 V12 Q17 16 0 12Z" fill="#3a3430" />
        <polygon points={octagon(6, 9, 3.8)} fill="#c99a00" />
        <polygon points={octagon(28, 9, 3.8)} fill="#c99a00" />
        <polygon points={octagon(17, 9, 8.6)} fill="#ffd400" stroke="#8a6500" strokeWidth="1" />
        <polygon points={octagon(17, 9, 4)} fill="#3a3430" />
      </svg>
      <span className="sr-only">drží pás</span>
    </span>
  );
}
