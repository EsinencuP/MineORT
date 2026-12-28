import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib";
import type { ChunkColumns } from "./chunk-codec";

/** A region is 32 x 32 chunks: 512 x 512 blocks. */
export const REGION_CHUNKS = 32;
export const REGION_BLOCKS = REGION_CHUNKS * 16;
const CELLS = REGION_BLOCKS * REGION_BLOCKS;
const FORMAT = 1;
const HEIGHT_OFFSET = 64;
const UNEXPLORED = 0xffff;
const MAX_RAW_BYTES = CELLS * 6 + 3 + 0xffff * 4;

/**
 * The surface of a whole region in one piece. A thousand separate chunk rows take several times
 * more space in the database than one packed region, and the map has to stay small.
 */
export type Surface = {
  /** height + 64, or 0xFFFF where no chunk has arrived */
  height: Uint16Array;
  depth: Uint8Array;
  /** 0xFFRRGGBB, 0 = nothing to draw */
  color: Uint32Array;
};

export const emptySurface = (): Surface => ({
  height: new Uint16Array(CELLS).fill(UNEXPLORED),
  depth: new Uint8Array(CELLS),
  color: new Uint32Array(CELLS),
});

/** Height of a block of the region, undefined where no chunk has arrived. */
export function heightAt(s: Surface | null, x: number, z: number) {
  const h = s ? s.height[z * REGION_BLOCKS + x] : UNEXPLORED;
  return h === UNEXPLORED ? undefined : h - HEIGHT_OFFSET;
}

/** Writes a chunk (world chunk coordinates) into its place in the region. */
export function putChunk(
  s: Surface,
  cx: number,
  cz: number,
  chunk: ChunkColumns,
) {
  const left = (cx & (REGION_CHUNKS - 1)) * 16;
  const top = (cz & (REGION_CHUNKS - 1)) * 16;
  chunk.columns.forEach((c, i) => {
    const at = (top + (i >> 4)) * REGION_BLOCKS + left + (i & 15);
    s.height[at] = c.height + HEIGHT_OFFSET;
    s.depth[at] = c.waterDepth;
    s.color[at] = c.color;
  });
}

/**
 *   byte     format (1)
 *   uint16   number of colours n, then n x uint32 LE colours
 *   512x512  bytes each: height low, height high (difference to the block on the left), water
 *            depth, colour number low, colour number high
 * All of it is Brotli-compressed; planes of similar bytes compress best.
 */
export function packSurface(s: Surface): Buffer {
  const numbers = new Map<number, number>();
  const planes = Buffer.alloc(CELLS * 5);
  for (let i = 0; i < CELLS; i++) {
    const before = i % REGION_BLOCKS ? s.height[i - 1] : 0;
    const step = (s.height[i] - before) & 0xffff;
    let n = numbers.get(s.color[i]);
    if (n === undefined) numbers.set(s.color[i], (n = numbers.size));
    planes[i] = step & 0xff;
    planes[CELLS + i] = step >> 8;
    planes[CELLS * 2 + i] = s.depth[i];
    planes[CELLS * 3 + i] = n & 0xff;
    planes[CELLS * 4 + i] = n >> 8;
  }
  if (numbers.size > 0xffff) throw new Error("too many colours in a region");
  const head = Buffer.alloc(3 + numbers.size * 4);
  head[0] = FORMAT;
  head.writeUInt16LE(numbers.size, 1);
  for (const [color, n] of numbers) head.writeUInt32LE(color, 3 + n * 4);
  return brotliCompressSync(Buffer.concat([head, planes]), {
    params: { [constants.BROTLI_PARAM_QUALITY]: 6 },
  });
}

export function unpackSurface(data: Buffer): Surface {
  const raw = brotliDecompressSync(data, { maxOutputLength: MAX_RAW_BYTES });
  if (raw[0] !== FORMAT) throw new Error(`unknown surface format ${raw[0]}`);
  const colors = raw.readUInt16LE(1);
  const at = 3 + colors * 4;
  if (raw.length !== at + CELLS * 5) throw new Error("damaged surface");
  const s = emptySurface();
  for (let i = 0; i < CELLS; i++) {
    const before = i % REGION_BLOCKS ? s.height[i - 1] : 0;
    s.height[i] = before + (raw[at + i] | (raw[at + CELLS + i] << 8));
    s.depth[i] = raw[at + CELLS * 2 + i];
    const n = raw[at + CELLS * 3 + i] | (raw[at + CELLS * 4 + i] << 8);
    if (n >= colors) throw new Error("damaged surface");
    s.color[i] = raw.readUInt32LE(3 + n * 4);
  }
  return s;
}
