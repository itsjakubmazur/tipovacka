import Link from "next/link";
import { getBelt } from "@/lib/data/rivalry";
import { BeltArt } from "@/components/belt/belt-art";

export function defensesLabel(n: number): string {
  if (n === 0) return "zatím bez obhajoby";
  return `${n} ${n === 1 ? "obhajoba" : n <= 4 ? "obhajoby" : "obhajob"}`;
}

/** Who holds the belt right now, and whose hands it went through. */
export async function BeltCard({ history = false }: { history?: boolean }) {
  const belt = await getBelt();
  if (!belt) return null;
  const past = belt.history.slice(0, -1).reverse();
  return (
    <section className="mat-surface overflow-hidden rounded-xl border">
      <div className="flex flex-col items-center gap-1 px-4 pb-4 pt-5 text-center">
        <BeltArt className="w-full max-w-64 drop-shadow-[0_10px_18px_rgba(0,0,0,0.45)]" />
        <h2 className="mt-2 text-sm font-medium text-neutral-600 dark:text-neutral-300">Pás drží</h2>
        <Link href={`/leaderboard/u/${belt.holderId}`} className="display-type max-w-full break-words text-4xl leading-tight hover:underline">
          {belt.nickname}
        </Link>
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          Získal na: {belt.reign.label} · {defensesLabel(belt.reign.defenses)}
        </p>
        <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
          Kdo vyhraje příští galavečer, ten si ho bere.
        </p>
      </div>
      {history && past.length > 0 && (
        <ol className="border-t border-black/10 px-4 py-3 text-sm dark:border-white/10">
          {past.map((reign) => (
            <li key={`${reign.userId}-${reign.galaId}`} className="flex justify-between gap-3 py-1">
              <span className="truncate font-medium">{reign.nickname}</span>
              <span className="shrink-0 text-neutral-600 dark:text-neutral-400">
                {reign.label} · {defensesLabel(reign.defenses)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
