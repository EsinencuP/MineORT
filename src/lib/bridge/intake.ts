import "server-only";
import { isEnabled } from "@/lib/flags";
import { awardFeats } from "@/lib/community/looks";
import { progressEnabled } from "@/lib/community/progress";
import { db } from "@/lib/supabase-admin";
import { parseGameEvent, type GameEvent } from "./events";

/** Answers in the order of the events: accepted, duplicate or unknown_player. */
export async function recordEvents(serverId: string, events: GameEvent[]) {
  const { data, error } = await db().rpc("bridge_record_events", {
    p_server: serverId,
    p_events: events,
    p_markers: isEnabled("ff_p1c_atlas"),
  });
  if (error) throw new Error(`bridge_record_events: ${error.message}`);
  const results = (data as { out_result: string }[]).map((r) => r.out_result);
  if (progressEnabled())
    await awardFeats([
      ...new Set(
        events
          .filter(
            (e, n) => e.type === "player.stats" && results[n] === "accepted",
          )
          .map((e) => e.player_uuid),
      ),
    ]);
  return results;
}

/** The server forgets an event after the answer, so what the site refused stays here for a while. */
export async function keepFailures(serverId: string, events: unknown[]) {
  if (!events.length) return;
  const { error } = await db().rpc("bridge_keep_failures", {
    p_server: serverId,
    p_events: events,
  });
  if (error) throw new Error(`bridge_keep_failures: ${error.message}`);
}

export type EventFailures = { type: string; count: number; last: string }[];

/** Refused events by type, the newest first. */
export async function listFailures(): Promise<EventFailures> {
  const { data, error } = await db()
    .from("bridge_event_failures")
    .select("type, received_at")
    .order("received_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`event failures: ${error.message}`);
  const types = new Map<string, EventFailures[number]>();
  for (const row of data) {
    const known = types.get(row.type);
    if (known) known.count++;
    else
      types.set(row.type, { type: row.type, count: 1, last: row.received_at });
  }
  return [...types.values()];
}

/** Reads refused events again, after the site has learned to understand them. */
export async function replayFailures() {
  const { data, error } = await db()
    .from("bridge_event_failures")
    .select("id, server_id, payload")
    .order("received_at")
    .limit(500);
  if (error) throw new Error(`event failures: ${error.message}`);
  const servers = new Map<string, { ids: string[]; events: GameEvent[] }>();
  for (const row of data) {
    const event = parseGameEvent(row.payload);
    if (!event) continue;
    const group = servers.get(row.server_id) ?? { ids: [], events: [] };
    group.ids.push(row.id);
    group.events.push(event);
    servers.set(row.server_id, group);
  }
  let done = 0;
  for (const [serverId, { ids, events }] of servers) {
    // a second reading is harmless: the database knows the events it has
    await recordEvents(serverId, events);
    const gone = await db()
      .from("bridge_event_failures")
      .delete()
      .in("id", ids);
    if (gone.error) throw new Error(`event failures: ${gone.error.message}`);
    done += ids.length;
  }
  return done;
}
