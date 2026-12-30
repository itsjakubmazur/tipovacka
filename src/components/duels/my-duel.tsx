import { VersusPoster } from "@/components/leaderboard/versus-poster";
import Link from "next/link";
import { getMyDuel, type NamedDuel } from "@/lib/data/rivalry";

function verdict(duel: NamedDuel): string {
  if (duel.outcome === "draw") return "Remíza, každý bere +1 bod do sezóny.";
  if (duel.outcome === "a") return "Souboj je tvůj, +2 body do sezóny.";
  return `Tentokrát bere body do sezóny ${duel.nickB}.`;
}

/** The viewer's one-on-one for one gala, once it has been drawn. */
export async function MyDuel({ eventId, userId }: { eventId: string; userId: string }) {
  const duel = await getMyDuel(eventId, userId);
  if (!duel) return null;
  const lead = duel.pointsA === duel.pointsB ? null : duel.pointsA > duel.pointsB ? "a" : "b";
  return (
    <section className="cut bg-surface">
      <h2 className="px-4 py-3 text-sm font-semibold">Tvůj souboj</h2>
      <VersusPoster
        a={{ nick: "Ty", points: duel.pointsA }}
        b={{ nick: duel.nickB, points: duel.pointsB }}
        lead={lead}
      />
      <p className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-400">
        {duel.outcome
          ? verdict(duel)
          : duel.b === null
            ? "Vyšel ti volný los, hraješ proti průměru celé party."
            : "Průběžně. Kdo bude mít po posledním zápase víc bodů, bere +2 do sezóny."}{" "}
        <Link href="/leaderboard?view=duels" className="font-medium underline underline-offset-2">
          Tabulka soubojů
        </Link>
      </p>
    </section>
  );
}
