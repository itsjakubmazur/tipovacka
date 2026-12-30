export type Member = { id: string; nickname: string };
export type TextPart = { text: string; member?: Member };

const isWordChar = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}_]/u.test(char);
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Cuts a message into plain text and @nicknames.
 *
 * Nicknames may contain spaces ("Tygr z Garáže"), so they are matched against
 * the party's list rather than read up to the next space; the longest wins. */
export function splitMentions(body: string, members: Member[]): TextPart[] {
  const byLength = [...members].sort((a, b) => b.nickname.length - a.nickname.length);
  const parts: TextPart[] = [];
  let plainFrom = 0;
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== "@" || isWordChar(body[i - 1])) continue;
    const member = byLength.find(({ nickname }) => {
      const end = i + 1 + nickname.length;
      return (
        nickname.length > 0 &&
        body.slice(i + 1, end).toLowerCase() === nickname.toLowerCase() &&
        !isWordChar(body[end])
      );
    });
    if (!member) continue;
    const end = i + 1 + member.nickname.length;
    if (i > plainFrom) parts.push({ text: body.slice(plainFrom, i) });
    parts.push({ text: body.slice(i, end), member });
    plainFrom = end;
    i = end - 1;
  }
  if (plainFrom < body.length) parts.push({ text: body.slice(plainFrom) });
  return parts;
}

export function mentionedIds(body: string, members: Member[]): string[] {
  return [...new Set(splitMentions(body, members).flatMap((part) => (part.member ? [part.member.id] : [])))];
}

/** Who to offer while "@bul" is being typed; null when no mention is. Accents
 * can be left out, the way people type on a phone. */
export function suggestMentions(beforeCaret: string, members: Member[]): { from: number; members: Member[] } | null {
  const from = beforeCaret.lastIndexOf("@");
  if (from < 0 || isWordChar(beforeCaret[from - 1])) return null;
  const query = fold(beforeCaret.slice(from + 1));
  const matching = members.filter((m) => fold(m.nickname).startsWith(query));
  return matching.length > 0 ? { from, members: matching } : null;
}
