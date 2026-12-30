import { COUNTERS } from "@/lib/community/metrics";
import { isDim } from "@/lib/map/dims";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The site keeps the ids of events for 90 days, so an older repeat could not be recognised. */
const OLDEST_MS = 80 * 86_400_000;
const FUTURE_MS = 5 * 60_000;
const COUNTER_LIMIT = 1e12;
const FIRST_MINECRAFT = Date.parse("2009-01-01T00:00:00Z");

export type GameEvent = {
  event_id: string;
  type:
    | "player.join"
    | "player.quit"
    | "player.stats"
    | "player.death"
    | "player.discoveries";
  player_uuid: string;
  occurred_at: string;
  values?: Record<string, number>;
  regions?: { dim: string; rx: number; rz: number }[];
  finds?: { kind: "biome" | "structure"; code: string; at: string }[];
  dim?: string;
  x?: number;
  y?: number;
  z?: number;
};

const within = (n: unknown, limit: number): n is number =>
  typeof n === "number" && Number.isInteger(n) && Math.abs(n) <= limit;

/** Returns only the known fields of a correct event, otherwise null. */
export function parseGameEvent(
  raw: unknown,
  now = Date.now(),
): GameEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const e = raw as Record<string, unknown>;
  const at =
    typeof e.occurred_at === "string" ? Date.parse(e.occurred_at) : NaN;
  if (
    typeof e.event_id !== "string" ||
    !UUID.test(e.event_id) ||
    typeof e.player_uuid !== "string" ||
    !UUID.test(e.player_uuid) ||
    // servers of the first version do not name it
    (e.schema_version ?? 1) !== 1 ||
    !(at > now - OLDEST_MS && at < now + FUTURE_MS)
  )
    return null;
  const base = {
    event_id: e.event_id.toLowerCase(),
    player_uuid: e.player_uuid.toLowerCase(),
    occurred_at: new Date(at).toISOString(),
  };
  switch (e.type) {
    case "player.join":
    case "player.quit":
      return { ...base, type: e.type };
    case "player.death":
      // without a place: the player died in a world that is not on the map
      if (e.dim === undefined) return { ...base, type: e.type };
      return isDim(e.dim) &&
        within(e.x, 3e7) &&
        within(e.y, 1e5) &&
        within(e.z, 3e7)
        ? { ...base, type: e.type, dim: e.dim, x: e.x, y: e.y, z: e.z }
        : null;
    case "player.stats": {
      const values = e.values;
      const regions = e.regions ?? [];
      if (
        !values ||
        typeof values !== "object" ||
        Array.isArray(values) ||
        !Array.isArray(regions) ||
        regions.length > 200
      )
        return null;
      const counters = Object.entries(values);
      if (
        counters.some(
          ([key, n]) =>
            key === "discovered_regions" ||
            !Object.hasOwn(COUNTERS, key) ||
            !within(n, COUNTER_LIMIT) ||
            n < 0,
        ) ||
        regions.some(
          (r) => !isDim(r?.dim) || !within(r.rx, 58594) || !within(r.rz, 58594),
        )
      )
        return null;
      return {
        ...base,
        type: e.type,
        values: Object.fromEntries(counters),
        regions: regions.map(({ dim, rx, rz }) => ({ dim, rx, rz })),
      };
    }
    case "player.discoveries": {
      if (!Array.isArray(e.finds) || e.finds.length > 200) return null;
      const finds = e.finds.map((f) => {
        // the first message of a player also carries what the game remembers from years ago
        const seen = typeof f?.at === "string" ? Date.parse(f.at) : NaN;
        return (f?.kind === "biome" || f?.kind === "structure") &&
          typeof f.code === "string" &&
          /^[a-z0-9_]{1,60}$/.test(f.code) &&
          seen > FIRST_MINECRAFT &&
          seen < now + FUTURE_MS
          ? {
              kind: f.kind as "biome" | "structure",
              code: f.code as string,
              at: new Date(seen).toISOString(),
            }
          : null;
      });
      return finds.every((f) => f !== null)
        ? { ...base, type: e.type, finds }
        : null;
    }
    default:
      return null;
  }
}
