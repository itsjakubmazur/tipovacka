import type { FighterHistoryEntry, FightStatsSide } from "@/lib/types";

export type Gauge = {
  key: "wins" | "finishes" | "hard" | "takedowns";
  label: string;
  /** 0-1, null when there is nothing to count from */
  value: number | null;
  /** the two numbers behind the bar, always shown next to it */
  text: string;
};

const FINISHES = new Set(["KO", "TKO", "SUB"]);

function gauge(key: Gauge["key"], label: string, part: number, whole: number, unit = ""): Gauge {
  return {
    key,
    label,
    value: whole > 0 ? Math.min(1, part / whole) : null,
    text: whole > 0 ? `${part} z ${whole}${unit}` : "bez dat",
  };
}

/** A fighter in four bars. Each one is a share of something that really
 * happened in OKTAGON ("6 z 8 výher"), never a made-up rating out of a
 * hundred. */
export function fighterGauges(
  history: Pick<FighterHistoryEntry, "outcome" | "result_type">[],
  career: FightStatsSide | null
): Gauge[] {
  const counted = history.filter((entry) => entry.outcome !== "no_contest");
  const wins = counted.filter((entry) => entry.outcome === "win");
  const finishes = wins.filter((entry) => FINISHES.has(entry.result_type ?? ""));
  return [
    gauge("wins", "Vyhrané zápasy", wins.length, counted.length),
    gauge("finishes", "Výhry před limitem", finishes.length, wins.length),
    gauge("hard", "Tvrdé zásahy", career?.significant_hits ?? 0, career?.hits ?? 0),
    gauge("takedowns", "Takedowny", career?.takedowns ?? 0, career?.takedown_attempts ?? 0, " pokusů"),
  ];
}
