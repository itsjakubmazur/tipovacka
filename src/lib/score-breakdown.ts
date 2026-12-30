import { METHOD_LABELS } from "@/lib/method-labels";
import { splitName } from "@/lib/fighter-name";
import type { Fight, Prediction } from "@/lib/types";

/** What a tip's points are actually for.
 *
 * "Trefa" told you nothing the number next to it didn't; this names which of
 * the three parts landed, and on a miss, who won instead.
 *
 * Mirrors calculate_points exactly - including that on a decision the third
 * point is for leaving the round empty, and that it is the *actual* method
 * that decides which rule applies, not the predicted one. */
export function scoreBreakdown(fight: Fight, prediction: Prediction | null): string {
  const hit = (prediction?.points ?? 0) > 0;
  if (!prediction) return hit ? "Trefa" : "Netrefeno";

  if (prediction.predicted_winner_id !== fight.winner_fighter_id) {
    const winner =
      fight.winner_fighter_id === fight.fighter_a.id
        ? fight.fighter_a
        : fight.winner_fighter_id === fight.fighter_b.id
          ? fight.fighter_b
          : null;
    const surname = winner?.name.split(" ").pop();
    if (!surname) return "Netrefeno";
    const how = fight.method ? METHOD_LABELS[fight.method] : null;
    return how ? `Netrefeno · vyhrál ${surname} (${how})` : `Netrefeno · vyhrál ${surname}`;
  }

  const decision = fight.method === "DECISION";
  const methodOk = prediction.predicted_method === fight.method;
  const roundOk = decision
    ? prediction.predicted_round == null
    : prediction.predicted_round === fight.result_round;

  if (decision) {
    if (methodOk && roundOk) return "Vítěz i způsob · na body";
    if (methodOk) return "Vítěz a způsob";
    if (roundOk) return "Vítěz · na body";
    return "Jen vítěz";
  }
  if (methodOk && roundOk) return "Vítěz, způsob i kolo";
  if (methodOk) return "Vítěz a způsob";
  if (roundOk) return "Vítěz a kolo";
  return "Jen vítěz";
}

/** A fight's points as the leaderboard counts them - jistotka doubles. */
export function pointsLabel(points: number | null | undefined, isBold?: boolean): string {
  if (points == null) return "—";
  if (points <= 0) return "0 b.";
  return isBold ? `+${points * 2} b. (×2)` : `+${points} b.`;
}

/** The tip itself in words, each part marked with whether it landed. `null`
 * means not graded yet. Same rules as above: miss the winner and nothing
 * counts. A decision has no round, so it is a single part. */
export function tipParts(fight: Fight, prediction: Prediction): { text: string; ok: boolean | null }[] {
  const picked = [fight.fighter_a, fight.fighter_b].find((f) => f.id === prediction.predicted_winner_id);
  const graded = prediction.points != null;
  const winnerOk = prediction.predicted_winner_id === fight.winner_fighter_id;
  const mark = (ok: boolean) => (graded ? winnerOk && ok : null);
  const parts = [
    { text: picked ? splitName(picked.name).last : "?", ok: mark(true) },
    {
      text: prediction.predicted_method === "DECISION" ? "na body" : METHOD_LABELS[prediction.predicted_method],
      ok: mark(prediction.predicted_method === fight.method),
    },
  ];
  if (prediction.predicted_round != null) {
    parts.push({
      text: `${prediction.predicted_round}. kolo`,
      ok: mark(fight.method !== "DECISION" && prediction.predicted_round === fight.result_round),
    });
  }
  return parts;
}
