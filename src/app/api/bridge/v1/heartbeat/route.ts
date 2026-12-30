import type { NextRequest } from "next/server";
import { authenticateBridge, bridgeJson, isAuthError } from "@/lib/bridge/auth";
import {
  isSnapshotColumnMissing,
  parseServerSnapshot,
} from "@/lib/site/server-snapshot";
import { gameLooks } from "@/lib/community/looks";
import { progressEnabled } from "@/lib/community/progress";
import { safely } from "@/lib/safe";
import { db } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const count = (v: unknown) =>
  Number.isInteger(v) && (v as number) >= 0 && (v as number) < 100000
    ? (v as number)
    : null;
const str = (v: unknown, max = 64) =>
  typeof v === "string" ? v.slice(0, max) : null;

const instant = (v: unknown) =>
  typeof v === "string" && !Number.isNaN(Date.parse(v))
    ? new Date(v).toISOString()
    : null;

export async function POST(req: NextRequest) {
  const raw = await req.text();
  // heartbeat stays available to an outdated Bridge so the admin can see why it is rejected
  const auth = await authenticateBridge(req, raw, "general", {
    allowOutdated: true,
  });
  if (isAuthError(auth)) return auth;

  let body: Record<string, unknown> = {};
  try {
    const input: unknown = raw ? JSON.parse(raw) : {};
    if (!input || typeof input !== "object" || Array.isArray(input))
      return bridgeJson({ error: "ERR_BAD_REQUEST" }, 400);
    body = input as Record<string, unknown>;
  } catch {
    return bridgeJson({ error: "ERR_BAD_REQUEST" }, 400);
  }

  // A heartbeat never lifts a pause: only an admin action does.
  const paused = auth.server.status === "paused";
  const heartbeat = {
    status: paused ? "paused" : "online",
    last_heartbeat_at: new Date().toISOString(),
    bridge_version: str(body.bridge_version),
    server_version: str(body.server_version),
    online_count: count(body.online_count),
    max_players: count(body.max_players),
    journal_epoch: instant(body.journal_epoch),
    whitelist_enabled:
      typeof body.whitelist_enabled === "boolean"
        ? body.whitelist_enabled
        : null,
  };
  const snapshot = parseServerSnapshot(body);
  const servers = db().from("bridge_servers");
  let { error } = await servers
    .update({ ...heartbeat, live_snapshot: snapshot })
    .eq("id", auth.serverId);
  if (error && isSnapshotColumnMissing(error)) {
    ({ error } = await servers.update(heartbeat).eq("id", auth.serverId));
  }
  if (error) throw new Error(`heartbeat update: ${error.message}`);

  const online = snapshot?.online_player_ids ?? [];
  const looks =
    !paused && progressEnabled()
      ? await safely("game looks", () => gameLooks(online), null)
      : null;
  return bridgeJson({
    ok: true,
    min_bridge_version: auth.server.min_bridge_version,
    paused,
    // absent when unknown: the server then keeps what it shows
    ...(looks && { looks }),
  });
}
