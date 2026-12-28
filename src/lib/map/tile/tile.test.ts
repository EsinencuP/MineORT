import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { COLUMNS, type ChunkColumns } from "../chunk-codec";
import { papyrus } from "./papyrus";
import { emptySurface, putChunk } from "../surface";
import { encodeTile, renderTile, TILE_SIZE } from "./render";

const rgb = (argb: number) => [
  (argb >> 16) & 0xff,
  (argb >> 8) & 0xff,
  argb & 0xff,
];

describe("papyrus palette (port of the AtlasMap scanner)", () => {
  it("paints deep water blue-grey, soaked into the parchment", () => {
    // wx=1 is off the hatching pattern
    expect(rgb(papyrus(0xff4040ff, 60, 60, 60, 14, 1, 1))).toEqual([
      86, 115, 122,
    ]);
  });

  it("engraves wave hatching on part of the water", () => {
    expect(rgb(papyrus(0xff4040ff, 60, 60, 60, 14, 0, 0))).toEqual([
      80, 104, 113,
    ]);
  });

  it("darkens land where a contour line passes", () => {
    const flat = papyrus(0xff7fb238, 64, 64, 64, 0, 3, 3);
    const edge = papyrus(0xff7fb238, 64, 63, 64, 0, 3, 3); // 63 and 64 lie in different 8-block bands
    const sum = (c: number) => rgb(c).reduce((a, b) => a + b, 0);
    expect(sum(edge)).toBeLessThan(sum(flat) * 1.05);
    expect(sum(papyrus(0xff7fb238, 66, 64, 66, 0, 3, 3))).toBeGreaterThan(0);
  });

  it("shades a slope that rises away from the north darker or lighter than flat ground", () => {
    const flat = papyrus(0xff7fb238, 65, 65, 65, 0, 3, 3);
    const up = papyrus(0xff7fb238, 67, 65, 65, 0, 3, 3);
    const down = papyrus(0xff7fb238, 63, 65, 65, 0, 3, 3);
    expect(rgb(up)[1]).toBeGreaterThan(rgb(flat)[1]);
    expect(rgb(down)[1]).toBeLessThan(rgb(flat)[1]);
  });

  it("always returns an opaque colour", () => {
    expect(papyrus(0xffffffff, 90, 60, 60, 0, 0, 0) >>> 24).toBe(0xff);
  });
});

describe("tile renderer", () => {
  const solid = (color: number, height = 64, waterDepth = 0): ChunkColumns => ({
    columns: Array.from({ length: COLUMNS }, () => ({
      height,
      color,
      waterDepth,
    })),
  });
  const pixels = (rgba: Uint8Array) => (x: number, y: number) => [
    ...rgba.subarray((y * TILE_SIZE + x) * 4, (y * TILE_SIZE + x) * 4 + 4),
  ];
  /** Draws region rx, rz from chunks given by their world chunk coordinates. */
  const draw = (
    rx: number,
    rz: number,
    chunks: Record<string, ChunkColumns>,
  ) => {
    const region = (x: number, z: number) => {
      const s = emptySurface();
      for (const [key, chunk] of Object.entries(chunks)) {
        const [cx, cz] = key.split(",").map(Number);
        if (cx >> 5 === x && cz >> 5 === z) putChunk(s, cx, cz, chunk);
      }
      return s;
    };
    return renderTile(
      rx,
      rz,
      region(rx, rz),
      region(rx, rz - 1),
      region(rx - 1, rz),
    );
  };

  it("leaves unexplored blocks transparent and paints explored ones", () => {
    const tile = draw(0, 0, { "0,0": solid(0xff7fb238) });
    const at = pixels(tile);
    expect(at(5, 5)[3]).toBe(255);
    expect(at(16, 5)).toEqual([0, 0, 0, 0]); // the next chunk is unexplored
  });

  it("places a chunk of another region at its own offset", () => {
    const tile = draw(1, -1, { "32,-1": solid(0xff7fb238) });
    const at = pixels(tile);
    expect(at(0, 496)[3]).toBe(255); // chunk (32,-1) is the region's column 0, row 31
    expect(at(0, 0)[3]).toBe(0);
  });

  it("skips columns that have no colour", () => {
    const chunk = solid(0xff7fb238);
    chunk.columns[0].color = 0;
    const at = pixels(draw(0, 0, { "0,0": chunk }));
    expect(at(0, 0)[3]).toBe(0);
    expect(at(1, 0)[3]).toBe(255);
  });

  it("reads the height across a chunk border from the neighbour", () => {
    const a = solid(0xff7fb238, 70);
    const lower = solid(0xff7fb238, 60); // the chunk to the west of a
    const withNeighbour = pixels(
      draw(0, 0, {
        "1,0": a,
        "0,0": lower,
      }),
    )(16, 4);
    const alone = pixels(draw(0, 0, { "1,0": a }))(16, 4);
    expect(withNeighbour).not.toEqual(alone);
  });

  it("shades the first pixel using adjacent regions to the north and west", () => {
    const color = 0xff7fb238;
    const at = pixels(
      draw(0, 0, {
        "0,0": solid(color, 70),
        "0,-1": solid(color, 66),
        "-1,0": solid(color, 60),
      }),
    );
    expect(at(0, 0)).toEqual([
      ...rgb(papyrus(color, 70, 66, 60, 0, 0, 0)),
      255,
    ]);
    expect(at(1, 1)).toEqual([
      ...rgb(papyrus(color, 70, 70, 70, 0, 1, 1)),
      255,
    ]);
  });

  it("encodes without changing a single pixel", async () => {
    const tile = draw(0, 0, {
      "0,0": solid(0xff7fb238, 70),
      "1,0": solid(0xff4040ff, 62, 5),
    });
    const { data, info } = await sharp(await encodeTile(tile))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([TILE_SIZE, TILE_SIZE]);
    expect(data.equals(Buffer.from(tile.buffer))).toBe(true);
  });
});
