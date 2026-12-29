import {
  claimsFor,
  topicsFor,
  topicsForViewer,
  type MapVisibility,
} from "@/lib/map/visibility";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ROSTER_SIZE = 200;
const TICKS_PER_DAY = 24_000;

export type OnlinePlayer = {
  uuid: string;
  nickname: string;
  visibility: MapVisibility;
  guildId: string | null;
};

export function visibleOnlineNames(
  players: OnlinePlayer[],
  viewer: { guildId: string | null; staff: boolean; ownId?: string | null },
) {
  const topics = new Set(topicsForViewer(claimsFor(viewer)));
  return players
    .filter(
      (player) =>
        player.uuid === viewer.ownId ||
        topicsFor(player).some((topic) => topics.has(topic)),
    )
    .map((player) => player.nickname)
    .sort((left, right) => left.localeCompare(right));
}

export function parseServerSnapshot(raw: unknown) {
  if (!raw || typeof raw !== "object") return null;
  const { world_time, online_player_ids } = raw as Record<string, unknown>;
  const worldTime =
    typeof world_time === "number" &&
    Number.isInteger(world_time) &&
    world_time >= 0 &&
    world_time < TICKS_PER_DAY
      ? world_time
      : null;
  const playerIds = Array.isArray(online_player_ids)
    ? [
        ...new Set(
          online_player_ids
            .slice(0, MAX_ROSTER_SIZE)
            .filter(
              (id): id is string => typeof id === "string" && UUID.test(id),
            )
            .map((id) => id.toLowerCase()),
        ),
      ]
    : null;
  return worldTime === null && playerIds === null
    ? null
    : { world_time: worldTime, online_player_ids: playerIds };
}

export function formatWorldTime(ticks: number) {
  const minutes = Math.floor((((ticks + 6_000) % TICKS_PER_DAY) * 60) / 1_000);
  return [Math.floor(minutes / 60), minutes % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

export function isSnapshotColumnMissing(error: {
  code: string;
  message: string;
}) {
  return (
    (error.code === "42703" || error.code === "PGRST204") &&
    error.message.includes("live_snapshot")
  );
}
