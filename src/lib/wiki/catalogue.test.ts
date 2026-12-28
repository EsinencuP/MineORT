import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ICON_IDS } from "@/lib/map/marker-rules";
import { WIKI, wikiKind } from "./catalogue";
import { WIKI_TEXTS } from "./texts";

describe("encyclopedia", () => {
  it("has a text for every article and no text without one", () => {
    expect(Object.keys(WIKI_TEXTS).sort()).toEqual(
      WIKI.map((e) => e.code).sort(),
    );
  });
  it("puts every place of the game into one article only", () => {
    const all = WIKI.flatMap((e) =>
      e.covers.map((code) => `${wikiKind(e)}:${code}`),
    );
    expect(new Set(all).size).toBe(all.length);
  });
  it("uses the pictures the site has", () => {
    for (const e of WIKI) {
      expect(ICON_IDS.has(e.icon), e.icon).toBe(true);
      if (e.art) expect(existsSync(`public/art/${e.art}.webp`)).toBe(true);
    }
  });
});
