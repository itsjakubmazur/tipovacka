import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { PAYOUT_CARD_ID } from "@/lib/startovne";

/** Who takes the pot of a finished gala paid for in advance, and whether the
 * money is on its way. Nobody has anything to pay here any more; the QR for
 * the treasurer is in admin. */
export async function PrepaidPool({
  winner,
  pot,
  sentTo,
  currentUserId,
  adminHref,
}: {
  winner: { user_id: string; nickname: string | null };
  pot: number;
  sentTo: string | null;
  currentUserId: string;
  /** set for the treasurer */
  adminHref?: string;
}) {
  const isWinner = winner.user_id === currentUserId;
  const sent = sentTo === winner.user_id;
  let missingAccount = false;
  if (isWinner && !sent) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("profile_bank_accounts")
      .select("bank_account")
      .eq("user_id", currentUserId)
      .maybeSingle();
    missingAccount = !data?.bank_account;
  }

  return (
    <section id={PAYOUT_CARD_ID} className="mat-surface flex flex-col gap-1 rounded-xl border p-4">
      <h2 className="display-type text-3xl leading-tight">V banku {pot} Kč</h2>
      <p className="text-sm">
        {isWinner ? "Bereš ho ty. " : <>Bere ho <strong>{winner.nickname ?? "Bez přezdívky"}</strong>. </>}
        {sent ? "Výhra je odeslaná." : "Výhra se teprve pošle."}
      </p>
      {missingAccount && (
        <Link href="/profile" className="mat-accent mt-2 flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold">
          Doplnit číslo účtu
        </Link>
      )}
      {adminHref && !sent && (
        <Link href={adminHref} className="flex min-h-11 items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline">
          Vyplatit výhru <ArrowRight className="size-4" />
        </Link>
      )}
    </section>
  );
}
