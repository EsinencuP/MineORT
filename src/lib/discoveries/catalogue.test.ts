import { expect, it } from "vitest";
import { DISCOVERIES } from "./catalogue";

it("puts every place of the game into one discovery only", () => {
  const all = DISCOVERIES.flatMap((d) =>
    d.covers.map((code) => `${d.kind}:${code}`),
  );
  expect(new Set(all).size).toBe(all.length);
  expect(new Set(DISCOVERIES.map((d) => d.code)).size).toBe(DISCOVERIES.length);
});
