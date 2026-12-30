import { describe, expect, it } from "vitest";
import { beltTopic, duelsTopic, weighInTopic } from "./chat-topics";

const night = {
  galaId: "g", label: "OKTAGON 101", date: "2027-01-21T18:00:00Z",
  winner: "Sprawl", previous: "Kimura", changed: true, defenses: 0,
};
const nextDay = Date.parse("2027-01-22T10:00:00Z");

describe("chat topics", () => {
  it("announces the belt only while it is news", () => {
    expect(beltTopic(night, nextDay)?.body).toContain("končí Kimura");
    expect(beltTopic({ ...night, changed: false, defenses: 2 }, nextDay)?.body).toContain("obhajob: 2");
    expect(beltTopic(night, Date.parse("2027-02-01T10:00:00Z"))).toBeNull();
  });

  it("lists the drawn duels and falls back when they would not fit", () => {
    const gala = { id: "g", label: "OKTAGON 102", completed: false };
    expect(duelsTopic(gala, [{ nickA: "Hák", nickB: "Zvon" }])?.body).toContain("Hák vs Zvon.");
    const many = Array.from({ length: 60 }, () => ({ nickA: "Dlouhá přezdívka", nickB: "Další" }));
    expect(duelsTopic(gala, many)!.body.length).toBeLessThanOrEqual(500);
    expect(duelsTopic({ ...gala, completed: true }, many)).toBeNull();
  });

  it("waits for the whole card to be weighed", () => {
    const event = { id: "g", label: "OKTAGON 101" };
    const done = { a: "Narkun", b: "Hála", kgA: 93, kgB: 91.2 };
    expect(weighInTopic(event, [done, { ...done, kgB: null }])).toBeNull();
    expect(weighInTopic(event, [done])?.body).toContain("Narkun 93 kg, Hála 91,2 kg");
    expect(weighInTopic(event, [])).toBeNull();
  });
});
