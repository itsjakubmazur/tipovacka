// How much is paid is a column on the gala, events.startovne_czk: new galas take
// it from the setting in admin, old ones keep what was really paid.

/** The payment card's element id: the floating kecárna bubble looks for it to
 * keep off the QR code, and a fight tapped before paying scrolls to it. */
export const PAYOUT_CARD_ID = "startovne";

/** Paid before the gala, to one account, or no tipping. Galas from before that
 * rule (`prepaid` false) are settled afterwards, everyone with the winner. The
 * same condition lives in the database as startovne_ok(). */
export function isPrepaid(event: { payouts_enabled: boolean; prepaid: boolean }): boolean {
  return event.payouts_enabled && event.prepaid;
}

/** Message for the bank transfer. Some banks refuse or mangle anything beyond
 * plain letters, and it is how the treasurer tells the payments apart. */
export function paymentMessage(...parts: string[]): string {
  return parts
    .join(" ")
    .normalize("NFD")
    .replace(/[^\x20-\x7e]/g, "")
    .replace(/[*%]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

/** Tapped a pick without having paid: show where that is done. */
export function goToStartovne() {
  document.getElementById(PAYOUT_CARD_ID)?.scrollIntoView({ behavior: "smooth", block: "center" });
}
