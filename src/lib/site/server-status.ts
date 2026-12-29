import "server-only";
import { cache } from "react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loadViewer } from "@/lib/map/viewer";
import type { MapVisibility } from "@/lib/map/visibility";
import { safely } from "@/lib/safe";
import { db } from "@/lib/supabase-admin";
import {
  isSnapshotColumnMissing,
  parseServerSnapshot,
  visibleOnlineNames,
} from "./server-snapshot";

export type ServerStatus = "online" | "offline" | "paused" | "unknown";

/** A server counts as offline after 90 s without heartbeat (protocol, section 3.1). */
export const OFFLINE_AFTER_MS = 90_000;

export function effectiveStatus(
  s: { status: string; last_heartbeat_at: string | null },
  now = Date.now(),
): ServerStatus {
  if (s.status === "paused") return "paused";
  if (!s.last_heartbeat_at) return "offline";
  return now - Date.parse(s.last_heartbeat_at) > OFFLINE_AFTER_MS
    ? "offline"
    : "online";
}

function preferredStatus(states: ServerStatus[]): ServerStatus {
  if (states.includes("online")) return "online";
  if (states.includes("paused")) return "paused";
  return states.length ? "offline" : "unknown";
}

export async function getPublicServerStatus(): Promise<ServerStatus> {
  const { data, error } = await db()
    .from("bridge_servers")
    .select("status, last_heartbeat_at");
  return error
    ? "unknown"
    : preferredStatus(data.map((server) => effectiveStatus(server)));
}

type Roster =
  | { state: "visible"; nicknames: string[] }
  | { state: "restricted" | "unavailable" };
export type PublicServerInfo = {
  status: ServerStatus;
  players: number | null;
  maxPlayers: number | null;
  version: string | null;
};

export type ServerOverviewInfo = PublicServerInfo & {
  worldTime: number | null;
  roster: Roster;
};

export const unknownServerInfo: ServerOverviewInfo = {
  status: "unknown",
  players: null,
  maxPlayers: null,
  version: null,
  worldTime: null,
  roster: { state: "unavailable" },
};

async function visibleRoster(playerIds: string[]): Promise<Roster> {
  const user = await getCurrentUser();
  if (!user) return { state: "restricted" };
  const viewer = await loadViewer(user);
  if (!viewer.member && !viewer.staff) return { state: "restricted" };
  if (playerIds.length === 0) return { state: "visible", nicknames: [] };

  const [{ data, error }, own] = await Promise.all([
    db().rpc("map_resolve_players", { p_uuids: playerIds }),
    db()
      .from("minecraft_identities")
      .select("mc_uuid")
      .eq("user_id", user.userId)
      .eq("binding_status", "confirmed")
      .maybeSingle(),
  ]);
  if (error) throw new Error(`server roster: ${error.message}`);
  const players = data as {
    out_mc_uuid: string;
    out_nickname: string;
    out_visibility: MapVisibility;
    out_guild_id: string | null;
  }[];
  return {
    state: "visible",
    nicknames: visibleOnlineNames(
      players.map((player) => ({
        uuid: player.out_mc_uuid,
        nickname: player.out_nickname,
        visibility: player.out_visibility,
        guildId: player.out_guild_id,
      })),
      { ...viewer, ownId: own.data?.mc_uuid },
    ),
  };
}

const latestServer = cache(async () => {
  const fields =
    "status, last_heartbeat_at, online_count, max_players, server_version";
  const servers = db().from("bridge_servers");
  let { data, error } = await servers
    .select(`${fields}, live_snapshot`)
    .order("created_at");
  if (error && isSnapshotColumnMissing(error)) {
    const previous = await servers.select(fields).order("created_at");
    data =
      previous.data?.map((row) => ({ ...row, live_snapshot: null })) ?? null;
    error = previous.error;
  }
  if (error || !data || data.length === 0) return null;
  const states = data.map((s) => effectiveStatus(s));
  const status = preferredStatus(states);
  const pick = data[Math.max(0, states.indexOf(status))];
  const snapshot =
    status === "online" ? parseServerSnapshot(pick.live_snapshot) : null;
  return {
    status,
    players:
      status === "online"
        ? ((pick.online_count as number | null) ?? null)
        : null,
    maxPlayers: (pick.max_players as number | null) ?? null,
    version: (pick.server_version as string | null) ?? null,
    snapshot,
  };
});

/** Public numbers, with a filtered roster only when a page displays one. */
export async function getPublicServerInfo(
  includeRoster = false,
): Promise<ServerOverviewInfo> {
  const latest = await latestServer();
  if (!latest) return unknownServerInfo;
  const { snapshot, ...info } = latest;
  const playerIds = snapshot?.online_player_ids;
  const roster =
    includeRoster && playerIds
      ? await safely<Roster>("server roster", () => visibleRoster(playerIds), {
          state: "unavailable",
        })
      : unknownServerInfo.roster;
  return { ...info, worldTime: snapshot?.world_time ?? null, roster };
}
