import "server-only";
import { db } from "@/lib/supabase-admin";
import type { Dim } from "./dims";
import type { Position } from "./positions";
import type { TrailHistory } from "./trail-geometry";

export async function recordTrailPositions(
  serverId: string,
  positions: Position[],
) {
  if (!positions.length) return;
  const { error } = await db().rpc("map_record_trails", {
    p_server: serverId,
    p_positions: positions,
  });
  if (error) throw new Error(`map_record_trails: ${error.message}`);
}

/** The last minutes of every path this player may see. The rules are in the database function. */
export async function loadTrails(
  viewer: { userId: string; staff: boolean },
  dim: Dim,
): Promise<TrailHistory> {
  const { data, error } = await db().rpc("map_read_trails", {
    p_user: viewer.userId,
    p_staff: viewer.staff,
    p_dim: dim,
  });
  if (error) throw new Error(`map_read_trails: ${error.message}`);
  return data as TrailHistory;
}

export async function purgeExpiredTrails() {
  const { data, error } = await db().rpc("map_purge_trails");
  if (error) throw new Error(`map_purge_trails: ${error.message}`);
  return data as number;
}
