import Image from "next/image";
import Link from "next/link";
import { getFighterBoards, getUpcomingCard, type FighterBoardRow, type UpcomingFight } from "@/lib/data/fighter-boards";

function Face({ fighter, className }: { fighter: UpcomingFight["a"]; className: string }) {
  const src = fighter.photo_url ?? fighter.fight_card_photo_url;
  return (
    <span className={`relative block shrink-0 overflow-hidden bg-black/5 dark:bg-white/5 ${className}`}>
      {src && <Image src={src} alt="" fill sizes="96px" className="object-cover object-top" />}
    </span>
  );
}

function Board({ title, rows }: { title: string; rows: FighterBoardRow[] }) {
  if (rows.length === 0) return null;
  const [first, ...rest] = rows;
  return (
    <section className="mat-surface overflow-hidden rounded-xl border">
      <Link href={`/fighters/${first.id}`} className="flex items-end gap-3 px-4 pt-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent">
        <span className="min-w-0 flex-1 pb-3">
          <h2 className="text-sm text-neutral-600 dark:text-neutral-300">{title}</h2>
          <span className="display-type block text-6xl leading-none tabular-nums text-yellow-700 dark:text-accent">{first.value}</span>
          <span className="mt-1 block truncate font-semibold">{first.name}</span>
        </span>
        <Face fighter={first} className="h-28 w-24 bg-transparent dark:bg-transparent" />
      </Link>
      <ol className="divide-y divide-black/5 border-t border-black/5 dark:divide-white/5 dark:border-white/10">
        {rest.map((row) => (
          <li key={row.id}>
            <Link href={`/fighters/${row.id}`} className="flex min-h-11 items-center justify-between gap-3 px-4 text-sm outline-none transition-colors hover:bg-black/[0.03] focus-visible:ring-2 focus-visible:ring-accent dark:hover:bg-white/5">
              <span className="truncate">{row.name}</span>
              <span className="font-bold tabular-nums">{row.value}</span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** What the page shows before anyone types: who fights next, and the records
 * of the whole archive. */
export async function FighterBoards() {
  const [boards, card] = await Promise.all([
    getFighterBoards().catch(() => null),
    getUpcomingCard().catch(() => null),
  ]);
  return (
    <div className="flex flex-col gap-6">
      {card && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">
            Kdo jde do klece na{" "}
            <Link href={`/events/${card.eventId}`} className="underline underline-offset-4">{card.label}</Link>
          </h2>
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {card.fights.map((fight) => (
              <li key={fight.id} className="mat-surface flex w-64 shrink-0 snap-start overflow-hidden rounded-xl border">
                {[fight.a, fight.b].map((fighter) => (
                  <Link key={fighter.id} href={`/fighters/${fighter.id}`} className="flex min-w-0 flex-1 flex-col outline-none focus-visible:ring-2 focus-visible:ring-accent">
                    <Face fighter={fighter} className="h-28 w-full" />
                    <span className="truncate px-2 py-2 text-center text-sm font-semibold">{fighter.name.split(" ").pop()}</span>
                  </Link>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}
      {boards && boards.fights.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          <Board title="Nejvíc ukončení" rows={boards.finishes} />
          <Board title="Nejvíc výher" rows={boards.wins} />
          <Board title="Nejvíc zápasů" rows={boards.fights} />
        </div>
      )}
    </div>
  );
}
