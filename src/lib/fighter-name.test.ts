import { expect, test } from "vitest";
import { splitName } from "./fighter-name";

test("splits first name and surname", () => {
  expect(splitName("Karlos Vémola")).toEqual({ first: "Karlos", last: "Vémola" });
  expect(splitName("Leandro Da Silva")).toEqual({ first: "Leandro", last: "Da Silva" });
  expect(splitName(" TBA ")).toEqual({ first: "", last: "TBA" });
});
