import type { Gauge } from "@/lib/fighter-gauges";
import { cn } from "@/lib/utils";

/** The bars. With `rival` each one also carries a notch where the other man
 * stands, so one look says who is ahead in what. */
export function FighterGauges({ gauges, rival, className }: { gauges: Gauge[]; rival?: Gauge[]; className?: string }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-4", className)}>
      {gauges.map((gauge, i) => {
        const other = rival?.[i].value ?? null;
        return (
          <div key={gauge.key}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <dt>{gauge.label}</dt>
              <dd className={cn("tabular-nums", gauge.value === null ? "text-neutral-600 dark:text-neutral-400" : "font-semibold")}>
                {gauge.text}
                {other !== null && <span className="sr-only">, soupeř {rival![i].text}</span>}
              </dd>
            </div>
            <div aria-hidden className="relative mt-1.5 h-3 bg-black/10 dark:bg-white/15">
              <span className="gauge-fill absolute inset-0 origin-left bg-foreground" style={{ transform: `scaleX(${gauge.value ?? 0})` }} />
              {other !== null && (
                <span
                  className="gauge-notch absolute -inset-y-1 w-1.5 border-x border-background bg-neutral-500"
                  style={{ left: `calc(${other} * (100% - 6px))` }}
                />
              )}
            </div>
          </div>
        );
      })}
    </dl>
  );
}
