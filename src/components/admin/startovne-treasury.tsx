"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PaymentDetails } from "@/components/events/payment-details";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/section-heading";
import { createClient } from "@/lib/supabase/client";
import { parseCzechAccount } from "@/lib/cz-payment";
import { PAYOUT_CARD_ID, paymentMessage } from "@/lib/startovne";

export type TreasuryRow = { userId: string; nickname: string; paid: boolean; revoked: boolean };

/** The treasurer's side of startovné: who says they have paid, how much should
 * be on the account, and after the gala the QR that sends it all to the winner. */
export function StartovneTreasury({
  eventId,
  eventLabel,
  stake,
  rows,
  completed,
  winner,
  winnerAccount,
  sentTo,
  sentToNickname,
}: {
  eventId: string;
  eventLabel: string;
  /** what one tipper pays at this gala */
  stake: number;
  rows: TreasuryRow[];
  completed: boolean;
  winner: { userId: string; nickname: string } | null;
  winnerAccount: string | null;
  sentTo: string | null;
  sentToNickname: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const paid = rows.filter((r) => r.paid).length;
  const pot = paid * stake;
  const settled = winner !== null && sentTo === winner.userId;

  async function run(write: PromiseLike<{ error: unknown }>) {
    setBusy(true);
    setError(false);
    const { error } = await write;
    setBusy(false);
    if (error) setError(true);
    else router.refresh();
  }

  const setPaid = (userId: string, next: boolean) => {
    const now = new Date().toISOString();
    return run(
      createClient()
        .from("event_payouts")
        .upsert(
          { event_id: eventId, user_id: userId, paid: next, paid_at: next ? now : null, revoked_at: next ? null : now },
          { onConflict: "event_id,user_id" }
        )
    );
  };

  const setSent = (to: string | null) =>
    run(
      createClient()
        .from("events")
        .update({ payout_sent_to: to, payout_sent_at: to ? new Date().toISOString() : null })
        .eq("id", eventId)
    );

  return (
    <div id={PAYOUT_CARD_ID} className="scroll-mt-20">
      <Section title="Startovné" className="gap-3">
        {completed && winner && (
          <div className="mat-surface flex flex-col gap-3 rounded-xl border p-4">
            <p className="text-sm">
              Vyhrál/a <strong>{winner.nickname}</strong> a bere <strong>{pot} Kč</strong>.
            </p>
            {sentTo && !settled && (
              <p className="text-sm text-red-700 dark:text-red-300">
                Výhra už odešla: {sentToNickname ?? "někomu jinému"}. Po opravě výsledků se ale vítěz změnil.
              </p>
            )}
            {settled ? (
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-green-800 dark:text-green-400">Výhra je odeslaná.</p>
                <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={() => setSent(null)}>
                  Vrátit zpět
                </Button>
              </div>
            ) : winnerAccount && parseCzechAccount(winnerAccount) ? (
              <>
                <PaymentDetails
                  account={winnerAccount}
                  amountCzk={pot}
                  message={paymentMessage("Vyhra", eventLabel)}
                />
                <Button type="button" variant="accent" size="lg" disabled={busy} onClick={() => setSent(winner.userId)}>
                  Výhru jsem odeslal/a
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm">V profilu zatím nemá číslo účtu. Jakmile ho doplní, objeví se tu QR platba.</p>
                <Button type="button" variant="outline" className="h-11" disabled={busy} onClick={() => setSent(winner.userId)}>
                  Vyplaceno jinak
                </Button>
              </>
            )}
          </div>
        )}

        <div className="mat-surface rounded-xl border">
          <div className="flex items-baseline justify-between gap-3 px-3 pb-2 pt-3">
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              Na účtu má být ({paid}× {stake} Kč)
            </p>
            <p className="display-type shrink-0 text-2xl leading-tight">{pot} Kč</p>
          </div>
          <ul className="divide-y divide-line border-t border-line">
            {rows.map((row) => (
              <li key={row.userId} className="flex items-center justify-between gap-3 py-1 pl-3 pr-1 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{row.nickname}</span>
                  <span
                    className={
                      row.paid
                        ? "text-xs text-green-800 dark:text-green-400"
                        : row.revoked
                          ? "text-xs text-red-700 dark:text-red-300"
                          : "text-xs text-neutral-600 dark:text-neutral-400"
                    }
                  >
                    {row.paid ? "Zaplaceno" : row.revoked ? "Zrušeno, tipy se nepočítají" : "Zatím nezaplaceno"}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-11 shrink-0"
                  disabled={busy}
                  aria-label={`${row.paid ? "Zrušit platbu" : "Potvrdit platbu"}: ${row.nickname}`}
                  onClick={() => setPaid(row.userId, !row.paid)}
                >
                  {row.paid ? "Nedorazilo" : "Potvrdit"}
                </Button>
              </li>
            ))}
          </ul>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            Uložení se nepodařilo, zkus to znovu.
          </p>
        )}
      </Section>
    </div>
  );
}
