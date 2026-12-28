import type { NextRequest } from "next/server";
import { authenticateBridge, bridgeJson, isAuthError } from "@/lib/bridge/auth";
import { parseGameEvent } from "@/lib/bridge/events";
import { isEnabled } from "@/lib/flags";
import { db } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

/** Visits, statistics and deaths. The answer names every event, so the server can forget it. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const auth = await authenticateBridge(req, raw, "general");
  if (isAuthError(auth)) return auth;

  let list: unknown;
  try {
    list = JSON.parse(raw).events;
  } catch {
    return bridgeJson({ error: "ERR_BAD_REQUEST" }, 400);
  }
  if (!Array.isArray(list) || list.length === 0 || list.length > 100)
    return bridgeJson({ error: "ERR_BAD_REQUEST" }, 400);

  const events = list.map((e) => parseGameEvent(e));
  const { data, error } = await db().rpc("bridge_record_events", {
    p_server: auth.serverId,
    p_events: events.filter(Boolean),
    p_markers: isEnabled("ff_p1c_atlas"),
  });
  if (error) throw new Error(`bridge_record_events: ${error.message}`);
  // the database answers in the same order
  const recorded = (data as { out_result: string }[]).values();
  return bridgeJson({
    results: events.map((e, i) =>
      e
        ? { event_id: e.event_id, result: recorded.next().value!.out_result }
        : {
            event_id: list[i]?.event_id ?? null,
            result: "rejected",
            code: "ERR_BAD_EVENT",
          },
    ),
  });
}
