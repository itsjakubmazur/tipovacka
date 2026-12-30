import { VersusPoster } from "@/components/leaderboard/versus-poster";
import Link from "next/link";
import { getMyDuel, type NamedDuel } from "@/lib/data/rivalry";

function verdict(duel: NamedDuel): string {
  if (duel.outcome === "void") return "Bez výsledku, tentokrát bez tvých tipů.";
  if (duel.outcome === "draw") return "Remíza, oba po bodu.";
  if (duel.outcome === "a") return duel.pointsB === null ? "Výhra kontumačně, soupeř netipoval." : "Souboj je tvůj, 2 body do tabulky.";
  return duel.pointsA === null ? "Kontumace, bez tipů to nešlo." : `Tentokrát bere body ${duel.nickB}.`;
}

/** The viewer's one-on-one for one gala. */
export async function MyDuel({ eventId, userId, live }: { eventId: string; userId: string; live: boolean }) {
  const duel = await getMyDuel(eventId, userId);
  if (!duel) return null;
  const scored = live || duel.outcome !== null;
  const lead = duel.outcome === "draw" || duel.outcome === "void" ? null : duel.outcome ?? ((duel.pointsA ?? 0) > (duel.pointsB ?? 0) ? "a" : (duel.pointsB ?? 0) > (duel.pointsA ?? 0) ? "b" : null);
  return (
    <section className="cut bg-surface">
      <h2 className="px-4 py-3 text-sm font-semibold">Tvůj souboj</h2>
      <VersusPoster
        a={{ nick: "Ty", points: scored ? (duel.pointsA ?? 0) : null }}
        b={{ nick: duel.nickB, points: scored ? (duel.pointsB ?? 0) : null }}
        lead={lead}
      />
      <p className="px-4 py-3 text-sm text-neutral-600 dark:text-neutral-400">
        {duel.outcome
          ? verdict(duel)
          : live
            ? "Průběžně. Kdo bude mít po posledním zápase víc bodů, bere souboj."
            : duel.b === null
              ? "Vyšel ti volný los, hraješ proti průměru celé party."
              : "Kdo z vás dá na galavečeru víc bodů, bere souboj."}{" "}
        <Link href="/leaderboard?view=duels" className="font-medium underline underline-offset-2">
          Tabulka soubojů
        </Link>
      </p>
    </section>
  );
}
