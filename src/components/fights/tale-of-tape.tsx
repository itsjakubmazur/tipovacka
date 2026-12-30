import { ArrowDown, ArrowUp } from "lucide-react";
import { FighterForm } from "@/components/fighters/fighter-form";
import { formatWeighIn } from "@/components/fights/fight-preview";
import { formatOktagonRecord } from "@/lib/fighter-history";
import { splitName } from "@/lib/fighter-name";
import { ageFromBirthDate, cn } from "@/lib/utils";
import type { FighterCardSummary } from "@/lib/data/card-extras";
import type { Fight, Fighter } from "@/lib/types";

type Row = { label: string; a: React.ReactNode; b: React.ReactNode };

/** The tale of the tape as a tale of the tape: the two men's numbers facing
 * each other across the name of the thing measured, big enough to read from
 * the couch. Each surname opens that fighter's profile. */
export function TaleOfTape({
  fight,
  history,
  onOpen,
}: {
  fight: Fight;
  history?: Record<string, FighterCardSummary>;
  /** opens the profile; without it the links are left out */
  onOpen?: (fighter: Fighter) => void;
}) {
  const { fighter_a: a, fighter_b: b } = fight;
  // once anyone has been on the scale the real weights replace the division's,
  // both sides at once, so the row never compares one with the other
  const weighed = fight.weigh_in_a_kg != null || fight.weigh_in_b_kg != null;
  const row = (label: string, read: (f: Fighter, side: "a" | "b") => React.ReactNode): Row => ({
    label,
    a: read(a, "a"),
    b: read(b, "b"),
  });
  const rows = [
    row("Pořadí", (f) =>
      f.oktagon_rank ? (
        <span className="inline-flex items-center gap-1">
          {f.oktagon_rank}
          {(f.oktagon_rank_change ?? 0) > 0 && <ArrowUp className="size-4 text-green-700 dark:text-green-400" aria-label="polepšil si" />}
          {(f.oktagon_rank_change ?? 0) < 0 && <ArrowDown className="size-4 text-red-700 dark:text-red-400" aria-label="pohoršil si" />}
        </span>
      ) : null
    ),
    row("V Oktagonu", (f) => {
      const record = history?.[f.id]?.record;
      return record && record.total > 0 ? formatOktagonRecord(record) : null;
    }),
    row(weighed ? "Na váze" : "Váha", (f, side) =>
      weighed
        ? formatWeighIn(side === "a" ? fight.weigh_in_a_kg : fight.weigh_in_b_kg)
        : f.weight_kg && `${f.weight_kg.toLocaleString("cs-CZ")} kg`
    ),
    row("Výška", (f) => f.height_cm && `${f.height_cm} cm`),
    row("Věk", (f) => f.birth_date && `${ageFromBirthDate(f.birth_date)} let`),
  ].filter((r) => r.a || r.b);

  return (
    <div>
      {onOpen && <div className="grid grid-cols-2 gap-3">
        {[a, b].map((fighter, i) => (
          <button
            key={fighter.id}
            type="button"
            disabled={fighter.is_tba}
            onClick={() => onOpen(fighter)}
            className={cn(
              "min-h-11 min-w-0 truncate text-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:no-underline",
              i === 0 ? "text-left" : "text-right"
            )}
          >
            {fighter.is_tba ? "Ještě neznámý" : `Profil: ${splitName(fighter.name).last}`}
          </button>
        ))}
      </div>}
      <dl>
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-line py-2">
            <dd className="display-type text-xl leading-none tabular-nums">{r.a || "–"}</dd>
            <dt className="order-none text-center text-sm text-neutral-600 dark:text-neutral-400">{r.label}</dt>
            <dd className="display-type text-right text-xl leading-none tabular-nums">{r.b || "–"}</dd>
          </div>
        ))}
        {history && [a, b].some((f) => (history[f.id]?.form.length ?? 0) > 0) && (
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-line py-3">
            <dd>
              <FighterForm form={history[a.id]?.form ?? []} />
            </dd>
            <dt className="text-center text-sm text-neutral-600 dark:text-neutral-400">Forma</dt>
            <dd>
              <FighterForm form={history[b.id]?.form ?? []} className="justify-end" />
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
