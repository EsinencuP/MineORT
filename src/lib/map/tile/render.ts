import sharp from "sharp";
import { heightAt, REGION_BLOCKS, type Surface } from "../surface";
import { papyrus } from "./papyrus";

/** One pixel per block. */
export const TILE_SIZE = REGION_BLOCKS;

/**
 * Paints one region, one pixel per block, the way the AtlasMap mod paints its tiles: shaded by the
 * slope towards the north and west neighbours. Blocks nobody has explored stay transparent, so the
 * parchment of the page shows through. A neighbour that has not arrived yet counts as flat.
 */
export function renderTile(
  rx: number,
  rz: number,
  surface: Surface,
  north: Surface | null = null,
  west: Surface | null = null,
): Uint8Array {
  const rgba = new Uint8Array(TILE_SIZE * TILE_SIZE * 4);
  const view = new DataView(rgba.buffer);
  const last = TILE_SIZE - 1;
  for (let z = 0; z < TILE_SIZE; z++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const at = z * TILE_SIZE + x;
      const h = heightAt(surface, x, z);
      if (h === undefined || surface.color[at] === 0) continue;
      const hn = z > 0 ? heightAt(surface, x, z - 1) : heightAt(north, x, last);
      const hw = x > 0 ? heightAt(surface, x - 1, z) : heightAt(west, last, z);
      const argb = papyrus(
        surface.color[at],
        h,
        hn ?? h,
        hw ?? h,
        surface.depth[at],
        rx * TILE_SIZE + x,
        rz * TILE_SIZE + z,
      );
      // RGBA byte order
      view.setUint32(at * 4, (((argb & 0x00ffffff) << 8) | 0xff) >>> 0, false);
    }
  }
  return rgba;
}

/** Lossless WebP: every pixel stays the same and the file is about half of a PNG. */
export function encodeTile(rgba: Uint8Array): Promise<Buffer> {
  return sharp(rgba, {
    raw: { width: TILE_SIZE, height: TILE_SIZE, channels: 4 },
  })
    .webp({ lossless: true, effort: 4 })
    .toBuffer();
}
