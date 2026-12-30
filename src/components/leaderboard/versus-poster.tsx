import { cn } from "@/lib/utils";

export type VersusSide = { nick: string; points: number | null; notes?: string[] };

/** Two tippers billed like a fight. The left half is always painted; whoever
 * trails gets a faded score, so the leader reads without a caption. */
export function VersusPoster({ a, b, lead }: { a: VersusSide; b: VersusSide; lead: "a" | "b" | null }) {
  const side = (key: "a" | "b", { nick, points, notes }: VersusSide) => (
    <div className={cn("flex min-w-0 flex-col justify-end", key === "b" ? "items-end text-right" : "text-black")}>
      {points !== null && (
        <span className={cn("display-type text-6xl leading-none tabular-nums", lead && lead !== key && "opacity-60")}>{points}</span>
      )}
      <span
        className="display-type max-w-full truncate leading-[1.28]"
        style={{ fontSize: `clamp(1.25rem, ${(84 / Math.max(nick.length, 4)).toFixed(1)}cqi, 2.5rem)` }}
      >
        {nick}
      </span>
      {notes?.map((note) => (
        <span key={note} className="text-sm">{note}</span>
      ))}
    </div>
  );
  return (
    <div className="fight relative isolate">
      <div aria-hidden className="corner corner-a corner-accent" />
      <div aria-hidden className="corner corner-b" />
      <div className="relative grid min-h-24 grid-cols-2 gap-10 px-4 py-3">
        {side("a", a)}
        {side("b", b)}
      </div>
    </div>
  );
}
