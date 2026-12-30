import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { FightLabel } from "@/components/fights/fight-label";
import { METHOD_LABELS } from "@/lib/method-labels";
import { FightMatchup } from "@/components/predictions/fight-matchup";
import { pointsLabel } from "@/lib/score-breakdown";
import type { Fight, Prediction } from "@/lib/types";

/** A tipper's read-only view of one fight: the same matchup the tipping card
 * shows, with their pick marked and what it scored underneath. */
export function TipBreakdownCard({
  fight,
  prediction,
  isBold,
}: {
  fight: Fight;
  prediction: Prediction | null;
  /** this fight carried the tipper's jistotka, so its points count twice */
  isBold?: boolean;
}) {
  const graded = prediction?.points != null;
  const hit = graded && prediction!.points! > 0;
  const winnerOk = graded && prediction!.predicted_winner_id === fight.winner_fighter_id;
  const methodOk = winnerOk && prediction!.predicted_method === fight.method;
  const roundOk =
    winnerOk &&
    (fight.method === "DECISION"
      ? prediction!.predicted_round == null
      : prediction!.predicted_round === fight.result_round);

  /** Green when that part of the tip landed, red when it didn't - the same
   * thing the tipping card says by colouring the pills you chose. */
  function part(ok: boolean, text: string) {
    if (!graded) return <span>{text}</span>;
    return (
      <span
        className={cn(
          "font-semibold",
          ok ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"
        )}
      >
        {text}
      </span>
    );
  }

  return (
    <div className="cut bg-surface">
      <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
        <FightLabel fight={fight} />
        {graded ? (
          <span
            className={cn(
              "shrink-0 rounded-full border px-2.5 py-1 shrink-0 text-sm font-bold tabular-nums",
              hit
                ? "mat-success text-green-800 dark:text-green-300"
                : "mat-danger text-red-700 dark:text-red-300"
            )}
          >
            {pointsLabel(prediction?.points, isBold)}
          </span>
        ) : (
          isBold && <Badge variant="accent">★ Jistotka ×2</Badge>
        )}
      </div>

      <FightMatchup
        fight={fight}
        eager
        highlight={
          prediction ? [{ fighterId: prediction.predicted_winner_id, tone: "accent" }] : undefined
        }
        tags={[
          ...(prediction
            ? [
                {
                  fighterId: prediction.predicted_winner_id,
                  label: isBold ? "Jistotka ×2" : "Tip",
                  tone: "accent" as const,
                },
              ]
            : []),
        ]}
      />

      <div className="border-t border-black/5 px-4 py-3 text-sm text-neutral-600 dark:border-white/10 dark:text-neutral-300">
        {prediction ? (
          <>
            Tvůj tip: {part(methodOk, METHOD_LABELS[prediction.predicted_method])}
            {" · "}
            {part(
              roundOk,
              prediction.predicted_round ? `${prediction.predicted_round}. kolo` : "na body"
            )}
          </>
        ) : (
          "Bez tipu"
        )}
      </div>
    </div>
  );
}
