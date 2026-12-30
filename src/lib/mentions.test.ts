import { describe, expect, it } from "vitest";
import { mentionedIds, splitMentions, suggestMentions } from "./mentions";

const members = [
  { id: "1", nickname: "Tygr" },
  { id: "2", nickname: "Tygr z Garáže" },
  { id: "3", nickname: "Hák" },
];

describe("mentions", () => {
  it("prefers the longest nickname, spaces included", () => {
    expect(mentionedIds("hele @Tygr z Garáže, co ty na to", members)).toEqual(["2"]);
    expect(mentionedIds("hele @tygr, co ty na to", members)).toEqual(["1"]);
  });

  it("ignores e-mails, longer words and strangers", () => {
    expect(mentionedIds("pepa@Hák @Hákon @Nikdo", members)).toEqual([]);
  });

  it("counts a person once and loses no text", () => {
    const body = "@Hák! A @Hák znovu";
    expect(mentionedIds(body, members)).toEqual(["3"]);
    expect(splitMentions(body, members).map((p) => p.text).join("")).toBe(body);
  });

  it("suggests while typing, without accents, and stops once it is written", () => {
    expect(suggestMentions("čau @ha", members)?.members.map((m) => m.id)).toEqual(["3"]);
    expect(suggestMentions("čau @", members)?.members).toHaveLength(3);
    expect(suggestMentions("čau @Hák ", members)).toBeNull();
    expect(suggestMentions("pepa@ha", members)).toBeNull();
  });
});
