import Image from "next/image";
import { FighterForm } from "@/components/fighters/fighter-form";
import { formatOktagonRecord, recentForm, type OktagonRecord } from "@/lib/fighter-history";
import { splitName } from "@/lib/fighter-name";
import { cn } from "@/lib/utils";
import type { Fighter, FighterHistoryEntry } from "@/lib/types";

/** Photo, flag, name, nickname and the two records - the block that says
 * *who this is*, wherever it appears.
 *
 * Shared by the sheet on a fight card and the fighter's own page on purpose:
 * they show the same fighter and used to be one copy-paste apart from
 * drifting. `size` is the only difference between them, because a modal
 * opened over a card has less room than a page that is only this. */
export function FighterIdentity({
  fighter,
  history,
  record,
  size = "sm",
  className,
}: {
  fighter: Pick<
    Fighter,
    "name" | "nickname" | "photo_url" | "fight_card_photo_url" | "record" | "flag_code" | "nationality" | "oktagon_rank"
  >;
  /** null while it is still loading - the records simply stay out until it
   * arrives, rather than flashing a zero */
  history: FighterHistoryEntry[] | null;
  record: OktagonRecord | null;
  size?: "sm" | "lg";
  className?: string;
}) {
  const photo = fighter.photo_url ?? fighter.fight_card_photo_url;
  const large = size === "lg";

  const { first, last } = splitName(fighter.name);

  return (
    <div className={cn("fight relative isolate flex shrink-0 overflow-hidden", large ? "min-h-72 lg:min-h-96" : "min-h-52", className)}>
      <div aria-hidden className="corner corner-b" style={{ clipPath: "polygon(62% 0, 100% 0, 100% 100%, 46% 100%)" }} />
      {photo && (
        <div className="absolute inset-y-0 right-0 w-[52%] overflow-hidden">
          <Image
            src={photo}
            alt=""
            width={480}
            height={672}
            sizes={large ? "(min-width: 1024px) 480px, 220px" : "240px"}
            className="absolute right-0 top-4 h-[135%] w-full object-contain object-right-top"
          />
        </div>
      )}
      <div className={cn("relative flex max-w-[66%] flex-col justify-end", large ? "gap-1 py-5" : "gap-0.5 p-5")}>
        <span className="flex items-center gap-2 text-sm font-medium">
          {fighter.flag_code && (
            <Image
              src={`https://flagcdn.com/h20/${fighter.flag_code}.png`}
              alt={fighter.nationality ?? ""}
              width={20}
              height={14}
              unoptimized
              className="h-3.5 w-auto shrink-0"
            />
          )}
          {first}
        </span>
        <h2
          className="display-type break-words leading-[1.05]"
          style={{ fontSize: `min(${large ? "7rem" : "4rem"}, ${(105 / Math.max(last.length, 4)).toFixed(1)}cqi)` }}
        >
          {last}
        </h2>
        {fighter.nickname && <p className="text-sm text-neutral-600 dark:text-neutral-300">{`„${fighter.nickname}“`}</p>}
        <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {[
            ["Kariéra", fighter.record],
            ["V Oktagonu", record && record.total > 0 ? formatOktagonRecord(record) : null],
            ["Pořadí", fighter.oktagon_rank],
          ].map(([label, value]) =>
            value ? (
              <div key={label} className="flex flex-col-reverse">
                <dt className="text-xs text-neutral-600 dark:text-neutral-300">{label}</dt>
                <dd className="display-type text-xl leading-tight tabular-nums">{value}</dd>
              </div>
            ) : null
          )}
        </dl>
        {history && history.length > 0 && <FighterForm form={recentForm(history)} className="mt-2" />}
      </div>
    </div>
  );
}
