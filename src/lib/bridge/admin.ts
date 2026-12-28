import "server-only";
import { randomBytes } from "node:crypto";
import { rpc } from "@/lib/access/store";
import { db } from "@/lib/supabase-admin";
import { encryptSecret } from "./crypto";

export type AdminServer = {
  id: string;
  name: string;
  status: string;
  paused_reason: string | null;
  last_heartbeat_at: string | null;
  bridge_version: string | null;
  server_version: string | null;
  online_count: number | null;
  max_players: number | null;
  last_reconcile_at: string | null;
  suspicious_snapshot_at: string | null;
  whitelist_enabled: boolean | null;
  keys: { key_id: string; slot: "A" | "B"; created_at: string }[];
};

export type AdminAction = {
  id: string;
  type: string;
  args: { nickname?: string };
  status: string;
  attempt: number;
  error_code: string | null;
  created_at: string;
  finished_at: string | null;
  server_id: string;
};

export type AdminDrift = {
  id: string;
  server_id: string;
  nickname: string;
  created_at: string;
};

const ACTION_COLUMNS =
  "id, type, args, status, attempt, error_code, created_at, finished_at, server_id";

/** Everything the page /admin/bridge shows. Key secrets never leave the database layer. */
export async function readBridgeAdmin() {
  const [servers, open, failed, done, retried, drift] = await Promise.all([
    db()
      .from("bridge_servers")
      .select(
        "id, name, status, paused_reason, last_heartbeat_at, bridge_version, server_version, online_count, max_players, last_reconcile_at, suspicious_snapshot_at, whitelist_enabled, bridge_keys(key_id, slot, status, created_at)",
      )
      .order("created_at"),
    db()
      .from("server_actions")
      .select(ACTION_COLUMNS)
      .in("status", ["queued", "leased", "failed_retryable"])
      .order("created_at")
      .limit(100),
    db()
      .from("server_actions")
      .select(ACTION_COLUMNS)
      .in("status", ["failed", "expired"])
      .order("created_at", { ascending: false })
      .limit(50),
    db()
      .from("server_actions")
      .select(ACTION_COLUMNS)
      .eq("status", "succeeded")
      .order("created_at", { ascending: false })
      .limit(20),
    db()
      .from("server_actions")
      .select("retry_of")
      .not("retry_of", "is", null)
      .order("created_at", { ascending: false })
      .limit(200),
    db()
      .from("whitelist_drift")
      .select("id, server_id, nickname, created_at")
      .eq("resolution", "open")
      .order("created_at")
      .limit(200),
  ]);
  for (const r of [servers, open, failed, done, retried, drift])
    if (r.error) throw new Error(`bridge admin: ${r.error.message}`);
  const again = new Set((retried.data ?? []).map((r) => r.retry_of));
  return {
    servers: (servers.data ?? []).map(({ bridge_keys, ...s }) => ({
      ...s,
      keys: bridge_keys
        .filter((k) => k.status === "active")
        .map(({ key_id, slot, created_at }) => ({ key_id, slot, created_at }))
        .sort((a, b) => String(a.slot).localeCompare(String(b.slot))),
    })) as AdminServer[],
    open: (open.data ?? []) as AdminAction[],
    failed: ((failed.data ?? []) as AdminAction[]).filter(
      (a) => !again.has(a.id),
    ),
    done: (done.data ?? []) as AdminAction[],
    drift: (drift.data ?? []) as AdminDrift[],
  };
}

export const createServer = (actorId: string, name: string) =>
  rpc<string>("admin_create_bridge_server", { p_actor: actorId, p_name: name });

/** The secret is returned once; only its ciphertext is stored. */
export async function issueKey(
  actorId: string,
  serverId: string,
  slot: "A" | "B",
) {
  const keyId = randomBytes(8).toString("hex");
  const secret = randomBytes(32).toString("hex");
  await rpc("admin_issue_bridge_key", {
    p_actor: actorId,
    p_server: serverId,
    p_slot: slot,
    p_key_id: keyId,
    p_secret_enc: encryptSecret(secret),
  });
  return { keyId, secret };
}

export const revokeKey = (actorId: string, keyId: string) =>
  rpc("admin_revoke_bridge_key", { p_actor: actorId, p_key_id: keyId });

export const pauseServer = (
  actorId: string,
  serverId: string,
  paused: boolean,
  reason: string | null,
) =>
  rpc("admin_pause_server", {
    p_actor: actorId,
    p_server: serverId,
    p_paused: paused,
    p_reason: reason,
  });

export const resendWhitelist = (actorId: string, serverId: string) =>
  rpc<number>("admin_resync_server", { p_actor: actorId, p_server: serverId });

export const retryAction = (actorId: string, actionId: string) =>
  rpc<string>("admin_retry_action", { p_actor: actorId, p_action: actionId });

export const resolveDrift = (
  actorId: string,
  driftId: string,
  decision: "remove" | "ignore",
) =>
  rpc("admin_resolve_drift", {
    p_actor: actorId,
    p_drift: driftId,
    p_decision: decision,
  });
