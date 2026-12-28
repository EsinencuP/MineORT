import "server-only";
import { db } from "@/lib/supabase-admin";
import { decodeChunk } from "./chunk-codec";
import type { Dim } from "./dims";
import {
  emptySurface,
  packSurface,
  putChunk,
  REGION_CHUNKS,
  unpackSurface,
  type Surface,
} from "./surface";
import { encodeTile, renderTile } from "./tile/render";

export type RegionRef = { serverId: string; dim: Dim; rx: number; rz: number };

type ChunkRow = { cx: number; cz: number; version: number; data: string };

/** PostgREST returns bytea as `\x` followed by hex. */
const fromBytea = (value: string) => Buffer.from(value.slice(2), "hex");

/** The packed region and its neighbours to the north and west, which the slope shading looks at. */
async function readRegions(ref: RegionRef) {
  const { data, error } = await db()
    .from("map_regions")
    .select("rx, rz, dirty, dirty_at, surface")
    .eq("server_id", ref.serverId)
    .eq("dim", ref.dim)
    .or(
      `and(rx.eq.${ref.rx},rz.eq.${ref.rz}),and(rx.eq.${ref.rx},rz.eq.${ref.rz - 1}),and(rx.eq.${ref.rx - 1},rz.eq.${ref.rz})`,
    );
  if (error) throw new Error(`map_regions read: ${error.message}`);
  return data as {
    rx: number;
    rz: number;
    dirty: boolean;
    dirty_at: string;
    surface: string | null;
  }[];
}

/** New chunks of the region (two reads fit the API row limit) and of the neighbours' edges. */
async function readInbox(ref: RegionRef): Promise<ChunkRow[]> {
  const firstX = ref.rx * REGION_CHUNKS;
  const firstZ = ref.rz * REGION_CHUNKS;
  const query = () =>
    db()
      .from("map_chunks")
      .select("cx, cz, version, data")
      .eq("server_id", ref.serverId)
      .eq("dim", ref.dim);
  const results = await Promise.all([
    ...[0, 16].map((half) =>
      query()
        .eq("rx", ref.rx)
        .eq("rz", ref.rz)
        .gte("cz", firstZ + half)
        .lt("cz", firstZ + half + 16),
    ),
    query().or(
      `and(cx.eq.${firstX - 1},cz.gte.${firstZ},cz.lt.${firstZ + REGION_CHUNKS}),and(cz.eq.${firstZ - 1},cx.gte.${firstX},cx.lt.${firstX + REGION_CHUNKS})`,
    ),
  ]);
  return results.flatMap(({ data, error }) => {
    if (error) throw new Error(`map_chunks read: ${error.message}`);
    return data as ChunkRow[];
  });
}

/**
 * Draws one dirty region and moves its new chunks into the packed surface. The result is stored
 * only if nothing marked the region dirty again in the meantime, so a chunk that arrives while a
 * build runs keeps the region dirty for the next one. Returns whether a tile was stored.
 */
export async function rebuildRegion(ref: RegionRef): Promise<boolean> {
  // the state first, the chunks second: a chunk that arrives in between changes dirty_at
  const regions = await readRegions(ref);
  const self = regions.find((r) => r.rx === ref.rx && r.rz === ref.rz);
  if (!self?.dirty) return false;

  const surfaces = new Map<string, Surface>();
  for (const r of regions)
    if (r.surface)
      surfaces.set(`${r.rx},${r.rz}`, unpackSurface(fromBytea(r.surface)));
  let newest = 0;
  for (const row of await readInbox(ref)) {
    const [rx, rz] = [row.cx >> 5, row.cz >> 5];
    const key = `${rx},${rz}`;
    let surface = surfaces.get(key);
    if (!surface) surfaces.set(key, (surface = emptySurface()));
    putChunk(surface, row.cx, row.cz, decodeChunk(fromBytea(row.data)));
    if (rx === ref.rx && rz === ref.rz)
      newest = Math.max(newest, Number(row.version));
  }

  const surface = surfaces.get(`${ref.rx},${ref.rz}`) ?? emptySurface();
  const tile = await encodeTile(
    renderTile(
      ref.rx,
      ref.rz,
      surface,
      surfaces.get(`${ref.rx},${ref.rz - 1}`),
      surfaces.get(`${ref.rx - 1},${ref.rz}`),
    ),
  );
  const { data: stored, error } = await db().rpc("map_store_tile", {
    p_server_id: ref.serverId,
    p_dim: ref.dim,
    p_rx: ref.rx,
    p_rz: ref.rz,
    p_dirty_at: self.dirty_at,
    p_tile: tile.toString("base64"),
    p_version: newest,
    p_surface: packSurface(surface).toString("base64"),
  });
  if (error) throw new Error(`map_store_tile: ${error.message}`);
  return stored === true;
}

/** Rebuilds the regions touched by a batch, oldest changes first, at most `limit` of them. */
export async function rebuildRegions(refs: RegionRef[], limit = 4) {
  const seen = new Set<string>();
  let built = 0;
  for (const ref of refs) {
    const key = `${ref.serverId}:${ref.dim}:${ref.rx}:${ref.rz}`;
    if (seen.has(key) || built >= limit) continue;
    seen.add(key);
    if (await rebuildRegion(ref)) built++;
  }
  return built;
}
