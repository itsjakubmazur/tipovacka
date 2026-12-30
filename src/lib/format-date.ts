/** Czech dates that come out the same on the server and in the browser.
 *
 * `toLocaleString("cs-CZ", { dateStyle, timeStyle })` lets ICU pick the glue
 * between date and time, and Node and the browser ship different ICU versions:
 * one says "16. ledna 2027 v 18:00", the other "16. ledna 2027 18:00". In a
 * client component that is a hydration mismatch (React #418). Here ICU only
 * supplies the numbers for Europe/Prague; the words are ours. */

const MONTHS = [
  "ledna", "února", "března", "dubna", "května", "června",
  "července", "srpna", "září", "října", "listopadu", "prosince",
];
const WEEKDAYS: Record<string, string> = {
  Mon: "po", Tue: "út", Wed: "st", Thu: "čt", Fri: "pá", Sat: "so", Sun: "ne",
};

const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Prague",
  weekday: "short",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(iso: string) {
  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(new Date(iso))) map[part.type] = part.value;
  return {
    weekday: WEEKDAYS[map.weekday] ?? "",
    day: Number(map.day),
    month: Number(map.month),
    year: map.year,
    time: `${map.hour}:${map.minute}`,
  };
}

/** 16. ledna 2027 */
export function longDate(iso: string): string {
  const p = parts(iso);
  return `${p.day}. ${MONTHS[p.month - 1]} ${p.year}`;
}

/** 16. ledna 2027 v 18:00 */
export function longDateTime(iso: string): string {
  return `${longDate(iso)} v ${parts(iso).time}`;
}

/** so 16. 1. */
export function shortDay(iso: string): string {
  const p = parts(iso);
  return `${p.weekday} ${p.day}. ${p.month}.`;
}

/** so 16. 1. 18:00 */
export function shortDateTime(iso: string): string {
  return `${shortDay(iso)} ${parts(iso).time}`;
}

/** 18:00 */
export function clockTime(iso: string): string {
  return parts(iso).time;
}

/** 1 den, 3 dny, 5 dní */
export function daysWord(n: number): string {
  if (n === 1) return "den";
  return n >= 2 && n <= 4 ? "dny" : "dní";
}
