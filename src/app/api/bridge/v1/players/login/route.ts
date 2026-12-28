import type { NextRequest } from "next/server";
import { authenticateBridge, bridgeJson, isAuthError } from "@/lib/bridge/auth";
import { loginStates, type OnlinePlayer } from "@/lib/bridge/login";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** First login: who has confirmed the nickname, and one-time codes for those who have not. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const auth = await authenticateBridge(req, raw, "auth");
  if (isAuthError(auth)) return auth;

  let players: OnlinePlayer[];
  try {
    const list: unknown = JSON.parse(raw).players;
    if (!Array.isArray(list) || list.length > 50) throw new Error("players");
    players = list.map((p) => {
      if (typeof p.nickname !== "string" || !UUID.test(p.uuid))
        throw new Error("player");
      return {
        uuid: p.uuid.toLowerCase(),
        nickname: p.nickname.slice(0, 40),
        code: p.code === true,
      };
    });
  } catch {
    return bridgeJson({ error: "ERR_BAD_REQUEST" }, 400);
  }
  if (auth.server.status === "paused")
    return bridgeJson({ error: "ERR_SERVER_PAUSED" }, 423);
  return bridgeJson({ players: await loginStates(auth.serverId, players) });
}
