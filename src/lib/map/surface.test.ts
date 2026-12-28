import { describe, expect, it } from "vitest";
import { COLUMNS, type ChunkColumns } from "./chunk-codec";
import {
  emptySurface,
  heightAt,
  packSurface,
  putChunk,
  unpackSurface,
} from "./surface";

/** Every column differs, with the lowest and the highest possible values among them. */
const bumpy = (seed: number): ChunkColumns => ({
  columns: Array.from({ length: COLUMNS }, (_, i) => ({
    height: i === 0 ? -64 : i === 1 ? 320 : ((i * 7 + seed) % 200) - 20,
    waterDepth: i % 256,
    color: i % 5 ? (0xff000000 | ((i * 7919 + seed) & 0xffffff)) >>> 0 : 0,
  })),
});

describe("packed region surface", () => {
  it("comes back exactly as it went in", () => {
    const s = emptySurface();
    putChunk(s, 0, 0, bumpy(1));
    putChunk(s, -1, -1, bumpy(2)); // the last chunk of a region left of zero
    putChunk(s, 63, 5, bumpy(3));
    expect(unpackSurface(packSurface(s))).toEqual(s);
  });

  it("knows an unexplored block from an empty one", () => {
    const s = emptySurface();
    putChunk(s, 1, 0, bumpy(0));
    expect(heightAt(s, 0, 0)).toBeUndefined();
    expect(heightAt(s, 16, 0)).toBe(-64);
    expect(heightAt(s, 17, 0)).toBe(320);
    expect(heightAt(null, 0, 0)).toBeUndefined();
  });

  it("replaces a chunk without touching its neighbours", () => {
    const s = emptySurface();
    putChunk(s, 4, 4, bumpy(1));
    putChunk(s, 5, 4, bumpy(2));
    const before = heightAt(s, 80, 65);
    putChunk(s, 4, 4, bumpy(9));
    expect(heightAt(s, 80, 65)).toBe(before);
    expect(heightAt(s, 66, 64)).toBe(bumpy(9).columns[2].height);
  });

  it("refuses damaged data", () => {
    expect(() => unpackSurface(Buffer.from("nonsense"))).toThrow();
    expect(() =>
      unpackSurface(packSurface(emptySurface()).subarray(0, 20)),
    ).toThrow();
  });

  it("stays small", () => {
    expect(packSurface(emptySurface()).length).toBeLessThan(100);
  });
});
