import type { NextRequest } from "next/server";
import { authenticateBridge, bridgeJson, isAuthError } from "@/lib/bridge/auth";
import { parseGameEvent } from "@/lib/bridge/events";
import { keepFailures, recordEvents } from "@/lib/bridge/intake";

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
  const recorded = (
    await recordEvents(
      auth.serverId,
      events.filter((e) => e !== null),
    )
  ).values();
  // diagnostics must not make the server repeat what has been recorded
  await keepFailures(
    auth.serverId,
    list.filter((_, i) => !events[i]),
  ).catch((e) => console.error("[bridge] refused events are not kept:", e));
  return bridgeJson({
    results: events.map((e, i) =>
      e
        ? { event_id: e.event_id, result: recorded.next().value! }
        : {
            event_id: list[i]?.event_id ?? null,
            result: "rejected",
            code: "ERR_BAD_EVENT",
          },
    ),
  });
}
