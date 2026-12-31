import type { NextRequest } from "next/server";
import { authenticateBridge, bridgeJson, isAuthError } from "@/lib/bridge/auth";
import { communityPlayer } from "@/lib/community/player";
import { db } from "@/lib/supabase-admin";

/**
 * /mineortmap clear: takes every marker and name off the map, and with `drawing: true` the drawn world
 * of this server too. The plugin lets only administrators do it; `player_uuid` is for the audit log
 * and is absent when the command came from the console.
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const auth = await authenticateBridge(req, raw, "general");
  if (isAuthError(auth)) return auth;
  let input: { drawing?: unknown; player_uuid?: unknown } | null;
  try {
    input = JSON.parse(raw);
  } catch {
    return bridgeJson({ error: "ERR_BAD_REQUEST" }, 400);
  }
  if (typeof input?.drawing !== "boolean")
    return bridgeJson({ error: "ERR_BAD_REQUEST" }, 400);
  const player = await communityPlayer(input.player_uuid);
  const { data, error } = await db().rpc("map_clear", {
    p_server: auth.serverId,
    p_actor: player?.userId ?? null,
    p_drawing: input.drawing,
  });
  if (error) throw new Error(`map_clear: ${error.message}`);
  return bridgeJson({ markers: data as number });
}
