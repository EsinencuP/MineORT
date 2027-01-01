import fs from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ACHIEVEMENTS,
  dress,
  FEAT_CODES,
  FEATS,
  gameLook,
  isAchievement,
  isFeat,
  NO_LOOK,
} from "./achievements";
import { COUNTERS } from "./metrics";

const lum = (hex: string) => {
  const lin = [1, 3, 5].map((at) => {
    const v = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe("heavy achievements", () => {
  it.each(FEAT_CODES)("%s can be counted, drawn and read", (code) => {
    const feat = FEATS[code];
    expect(code).toMatch(/^feat_[a-z]{2,20}$/);
    expect(COUNTERS).toHaveProperty(feat.metric);
    // a nickname on the ground of the page and on a tile, light and dark (AA)
    for (const ground of ["#ffffff", "#eef4ea", "#e3ebdd"])
      expect(contrast(feat.ink[0], ground)).toBeGreaterThanOrEqual(4.5);
    for (const ground of ["#1a2026", "#12171c", "#232b33"])
      expect(contrast(feat.ink[1], ground)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(ACHIEVEMENTS))("%s has its picture", (_, { icon }) => {
    expect(fs.existsSync(`public/map/ui/markers/${icon}.png`)).toBe(true);
  });

  it("knows its own codes only", () => {
    expect(isAchievement("marker")).toBe(true);
    expect(isFeat("marker")).toBe(false);
    expect(isFeat("feat_dragon")).toBe(true);
    expect(isAchievement("toString")).toBe(false);
  });
});

describe("dress", () => {
  it("mixes the tag of one achievement with the colour of another", () => {
    let look = dress(NO_LOOK, "feat_dragon", "title", true);
    look = dress(look, "marker", "title", true);
    look = dress(look, "feat_fish", "color", true);
    expect(look).toEqual({ title: "marker", color: "feat_fish" });
    expect(dress(look, "marker", "title", false).title).toBeNull();
    expect(dress(look, "feat_fish", "color", false).color).toBeNull();
  });

  it("a small achievement gives only a tag", () => {
    expect(dress(NO_LOOK, "marker", "color", true)).toEqual(NO_LOOK);
  });
});

describe("the look for the game", () => {
  it("says it in words and in the colours for a dark chat", () => {
    expect(gameLook({ title: "feat_dragon", color: "feat_fish" })).toEqual({
      tag: "Dragonborn",
      tag_color: "#c9a2ff",
      tag_about: "Победить дракона Края 10 раз",
      color: "#7db4ff",
    });
    expect(gameLook({ title: "marker", color: null })).toEqual({
      tag: "Следопыт",
      tag_color: null,
      tag_about: "Первая одобренная публичная метка",
      color: null,
    });
    expect(gameLook(NO_LOOK)).toBeNull();
  });
});
