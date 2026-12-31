import type { NextRequest } from "next/server";
import { authenticateBridge, bridgeJson, isAuthError } from "@/lib/bridge/auth";
import { chatEnabled, chatForGame, say } from "@/lib/community/chat";
import { communityPlayer } from "@/lib/community/player";
import { SocialError } from "@/lib/social/errors";

const PORTION = 20;
type Line = { player_uuid?: unknown; text?: unknown; operation_id?: unknown };

/**
 * One exchange of the common chat: the server brings what its players have written and takes what was
 * written on the site and in Telegram.
 */
export async function POST(req: NextRequest) {
  if (!chatEnabled()) return new Response(null, { status: 404 });
  const raw = await req.text();
  const auth = await authenticateBridge(req, raw, "general");
  if (isAuthError(auth)) return auth;
  let input: { messages?: unknown; after?: unknown } | null;
  try {
    input = JSON.parse(raw);
  } catch {
    return bridgeJson({ error: "ERR_BAD_REQUEST" }, 400);
  }
  const lines = input?.messages ?? [];
  const seen = input?.after ?? null;
  if (
    !Array.isArray(lines) ||
    lines.length > PORTION ||
    (seen !== null && !(Number.isSafeInteger(seen) && (seen as number) >= 0))
  )
    return bridgeJson({ error: "ERR_BAD_REQUEST" }, 400);

  // one after another: the chat keeps the order in which the players spoke
  for (const line of lines as (Line | null)[]) {
    const player = await communityPlayer(line?.player_uuid);
    if (!player) continue;
    try {
      await say(player.userId, "game", line?.text, line?.operation_id);
    } catch (error) {
      // the players of the game have seen the message already; only the site goes without it
      if (!(error instanceof SocialError)) throw error;
    }
  }
  return bridgeJson(await chatForGame(seen as number | null));
}
