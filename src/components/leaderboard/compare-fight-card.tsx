import { FightLabel } from "@/components/fights/fight-label";
import { METHOD_LABELS } from "@/lib/method-labels";
import { FightMatchup } from "@/components/predictions/fight-matchup";
import { pointsLabel } from "@/lib/score-breakdown";
import { COMPARE_B_TEXT } from "@/lib/compare-tone";
import type { Fight, Prediction } from "@/lib/types";

/** Two tippers on the same fight. Same matchup as everywhere else - the
 * difference is that both picks are marked, each in its own colour, so you
 * can see at a glance where they split. */
export function CompareFightCard({
  fight,
  predictionA,
  predictionB,
  nicknameA,
  nicknameB,
  boldA,
  boldB,
}: {
  fight: Fight;
  predictionA: Prediction | null;
  predictionB: Prediction | null;
  nicknameA: string;
  nicknameB: string;
  /** whether this fight is that tipper's jistotka */
  boldA?: boolean;
  boldB?: boolean;
}) {

  function tipLine(nickname: string, prediction: Prediction | null) {
    if (!prediction) return `${nickname}: bez tipu`;
    const round = prediction.predicted_round ? `${prediction.predicted_round}. kolo` : "na body";
    return `${nickname}: ${METHOD_LABELS[prediction.predicted_method]} · ${round}`;
  }

  return (
    <div className="cut bg-surface">
      <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
        <FightLabel fight={fight} />
        <div className="flex items-center gap-3 shrink-0 text-sm font-bold tabular-nums">
          <span className="text-yellow-700 dark:text-accent">
            {nicknameA} {pointsLabel(predictionA?.points, boldA)}
          </span>
          <span className={COMPARE_B_TEXT}>
            {nicknameB} {pointsLabel(predictionB?.points, boldB)}
          </span>
        </div>
      </div>

      <FightMatchup
        fight={fight}
        eager
        highlight={[
          ...(predictionA
            ? [{ fighterId: predictionA.predicted_winner_id, tone: "accent" as const }]
            : []),
          ...(predictionB
            ? [{ fighterId: predictionB.predicted_winner_id, tone: "blue" as const }]
            : []),
        ]}
        tags={[
          ...(predictionA
            ? [
                {
                  fighterId: predictionA.predicted_winner_id,
                  label: boldA ? `${nicknameA} ×2` : nicknameA,
                  tone: "accent" as const,
                },
              ]
            : []),
          ...(predictionB
            ? [
                {
                  fighterId: predictionB.predicted_winner_id,
                  label: boldB ? `${nicknameB} ×2` : nicknameB,
                  tone: "blue" as const,
                },
              ]
            : []),
        ]}
      />

      <div className="flex flex-col gap-0.5 border-t border-black/5 px-4 py-3 text-sm text-neutral-600 dark:border-white/10 dark:text-neutral-300">
        <p>{tipLine(nicknameA, predictionA)}</p>
        <p>{tipLine(nicknameB, predictionB)}</p>
      </div>
    </div>
  );
}
