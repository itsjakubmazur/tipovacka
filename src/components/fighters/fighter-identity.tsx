import { FighterForm } from "@/components/fighters/fighter-form";
import { FighterStage, type StageFighter } from "@/components/fighters/fighter-stage";
import { formatOktagonRecord, recentForm, type OktagonRecord } from "@/lib/fighter-history";
import type { Fighter, FighterHistoryEntry } from "@/lib/types";

/** The top of a fighter's page: his entrance, and under his feet the numbers
 * people quote about him. */
export function FighterIdentity({
  fighter,
  history,
  record,
}: {
  fighter: StageFighter & Pick<Fighter, "record" | "oktagon_rank">;
  history: FighterHistoryEntry[];
  record: OktagonRecord;
}) {
  const facts = [
    ["Kariéra", fighter.record],
    ["V Oktagonu", record.total > 0 ? formatOktagonRecord(record) : null],
    ["Pořadí", fighter.oktagon_rank],
  ].filter(([, value]) => value);

  return (
    <div className="cut bg-surface">
      <FighterStage fighter={fighter} as="h1" eager />
      <div className="relative flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-5 py-4">
        <dl className="flex flex-wrap gap-x-6 gap-y-2">
          {facts.map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse">
              <dt className="text-xs text-neutral-600 dark:text-neutral-300">{label}</dt>
              <dd className="display-type text-3xl leading-tight tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {history.length > 0 && <FighterForm form={recentForm(history)} className="pb-1" />}
      </div>
    </div>
  );
}
