/** What the app throws into the kecárna by itself, so that there is something
 * to talk about between galas. Written here, posted by /api/internal/chat-topics; every
 * topic has a key, so it can only ever appear once.
 *
 * A new card, the entry-fee winner and corrected results are announced by the
 * scraper, which is the one that learns about them. */

export type Topic = { key: string; eventId: string; body: string };

const MAX_LENGTH = 500;
/** Older news than this is not news; also keeps the first run from telling
 * the whole history. */
const FRESH_MS = 3 * 86_400_000;

export type BeltNight = {
  galaId: string;
  label: string;
  date: string;
  winner: string;
  previous: string;
  changed: boolean;
  defenses: number;
};

export function beltTopic(night: BeltNight | null, now: number): Topic | null {
  if (!night || now - Date.parse(night.date) > FRESH_MS) return null;
  return {
    key: `belt:${night.galaId}`,
    eventId: night.galaId,
    body: night.changed
      ? `Pás mění majitele. ${night.label} ovládl/a ${night.winner}, končí ${night.previous}. Kdo si pro něj dojde příště?`
      : `${night.winner} drží pás i po ${night.label}. Úspěšných obhajob: ${night.defenses}. Zastaví to někdo?`,
  };
}

export function duelsTopic(
  gala: { id: string; label: string; completed: boolean } | null,
  duels: { nickA: string; nickB: string }[]
): Topic | null {
  if (!gala || gala.completed || duels.length === 0) return null;
  const intro = `Souboje na ${gala.label} jsou vylosované. `;
  const pairs = intro + duels.map((d) => `${d.nickA} vs ${d.nickB}`).join(", ") + ".";
  return {
    key: `duels:${gala.id}`,
    eventId: gala.id,
    body: pairs.length <= MAX_LENGTH ? pairs : `${intro}Mrkni, na koho jdeš.`,
  };
}

export type Weighed = { a: string; b: string; kgA: number | null; kgB: number | null };

const kg = (value: number) => `${value.toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} kg`;

/** Once everyone on the card has been on the scale. */
export function weighInTopic(event: { id: string; label: string }, fights: Weighed[]): Topic | null {
  if (fights.length === 0 || fights.some((f) => f.kgA === null || f.kgB === null)) return null;
  const gap = (f: Weighed) => Math.abs(f.kgA! - f.kgB!);
  const widest = fights.reduce((best, f) => (gap(f) > gap(best) ? f : best));
  const detail =
    gap(widest) >= 0.5
      ? ` Největší rozdíl: ${widest.a} ${kg(widest.kgA!)}, ${widest.b} ${kg(widest.kgB!)}.`
      : " Všechny dvojice jsou skoro nastejno.";
  return {
    key: `weighin:${event.id}`,
    eventId: event.id,
    body: `Na ${event.label} je naváženo.${detail} Mění to někomu tip?`,
  };
}
