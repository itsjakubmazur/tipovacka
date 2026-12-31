"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp } from "lucide-react";
import { PaymentDetails } from "@/components/events/payment-details";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { parseCzechAccount } from "@/lib/cz-payment";
import { goToStartovne, PAYOUT_CARD_ID } from "@/lib/startovne";

/** Pay first, then tip. The app takes the player's word for it: one tap and
 * tipping opens. The treasurer compares the list with the bank and can take
 * the word back, which is the `revoked` state. */
export function StartovneGate({
  eventId,
  userId,
  account,
  message,
  stake,
  revoked,
  locked,
  isTreasurer,
}: {
  eventId: string;
  userId: string;
  account: string | null;
  message: string;
  stake: number;
  revoked: boolean;
  locked: boolean;
  isTreasurer: boolean;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function confirm() {
    setSaving(true);
    setError(false);
    const { error } = await createClient()
      .from("event_payouts")
      .upsert(
        { event_id: eventId, user_id: userId, paid: true, paid_at: new Date().toISOString() },
        { onConflict: "event_id,user_id" }
      );
    if (error) {
      setSaving(false);
      setError(true);
      return;
    }
    // stays "Odemykám…" until the refreshed page takes this card away
    router.refresh();
  }

  const payable = account && parseCzechAccount(account) && !isTreasurer && !locked;

  return (
    <section
      id={PAYOUT_CARD_ID}
      aria-labelledby="startovne-title"
      className="mat-surface flex scroll-mt-20 flex-col gap-3 rounded-xl border p-4"
    >
      <div>
        <h2 id="startovne-title" className="display-type text-3xl leading-tight">
          {revoked ? "Platba nedorazila" : "Nejdřív startovné"}
        </h2>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
          {revoked
            ? "Pokladník tvoje startovné na účtu nenašel, takže se tvoje tipy nepočítají. Ozvi se mu, jakmile to potvrdí, jedeš dál."
            : isTreasurer
              ? "Pokladník jsi ty, takže nic neposíláš. Svůj podíl v banku jen potvrď."
              : `Pošli ${stake} Kč, odklikni to a tipování se odemkne. Celý bank bere vítěz večera.`}
        </p>
      </div>

      {payable && <PaymentDetails account={account} amountCzk={stake} message={message} />}
      {!payable && !isTreasurer && !locked && (
        <p className="text-sm font-semibold">Číslo účtu ještě není nastavené, domluv se s pokladníkem.</p>
      )}

      {!revoked && (
        <Button type="button" variant="accent" size="lg" onClick={confirm} disabled={saving}>
          {saving ? "Odemykám…" : isTreasurer ? "Potvrdit a tipovat" : "Zaplatil/a jsem"}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          Nepodařilo se to uložit. Zkontroluj připojení a zkus to znovu.
        </p>
      )}
    </section>
  );
}

/** Takes the place of "Netipnuto: 6" while there is nothing to tip yet. Out of
 * the way whenever the payment card itself is on screen. */
export function StartovneJump({ label }: { label: string }) {
  const [cardVisible, setCardVisible] = useState(true);

  useEffect(() => {
    const card = document.getElementById(PAYOUT_CARD_ID);
    if (!card) return;
    const observer = new IntersectionObserver(([entry]) => setCardVisible(entry.isIntersecting), {
      // a strip left under the header does not count
      rootMargin: "-120px 0px 0px 0px",
    });
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  if (cardVisible) return null;
  return (
    <button
      type="button"
      onClick={goToStartovne}
      className="mat-accent fixed bottom-24 right-4 z-30 flex min-h-11 items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-semibold outline-none transition-transform focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 active:scale-95 md:bottom-6"
    >
      <ArrowUp className="size-4" />
      {label}
    </button>
  );
}
