import { describe, expect, it } from "vitest";
import { isSignedByScraper } from "./signed-request";

// the same vector is checked from the Python side in test_cron_chat_topics.py
const STAMP = "1800000000";
const SIGNATURE = "6248753f10e804bb398508ce863219c7226c431636c8c4263078848bd77a81e7";
const at = Number(STAMP) * 1000;
const headers = (signature = SIGNATURE) => new Headers({ "X-Timestamp": STAMP, "X-Signature": signature });

describe("isSignedByScraper", () => {
  it("accepts a fresh signature and nothing else", () => {
    expect(isSignedByScraper("chat-topics", headers(), "test-key", at)).toBe(true);
    expect(isSignedByScraper("chat-topics", headers(), "other-key", at)).toBe(false);
    expect(isSignedByScraper("something-else", headers(), "test-key", at)).toBe(false);
    expect(isSignedByScraper("chat-topics", headers(), "test-key", at + 600_000)).toBe(false);
    expect(isSignedByScraper("chat-topics", headers("x"), "test-key", at)).toBe(false);
    expect(isSignedByScraper("chat-topics", new Headers(), "test-key", at)).toBe(false);
    expect(isSignedByScraper("chat-topics", headers(), undefined, at)).toBe(false);
  });
});
