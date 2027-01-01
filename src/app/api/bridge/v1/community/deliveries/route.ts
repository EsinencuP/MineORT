import type { NextRequest } from "next/server";
import { authenticateBridge, bridgeJson, isAuthError } from "@/lib/bridge/auth";
import { FEATS, gameLook, isFeat } from "@/lib/community/achievements";
import {
  achievementOf,
  mutedScopes,
  notificationLabels,
  notificationPreferences,
  notificationsEnabled,
  notificationTarget,
  visibleOnChannel,
  type Notification,
} from "@/lib/community/notifications";
import { smsMessage } from "@/lib/community/sms";
import { EVENT_ID } from "@/lib/social/events";
import type { Viewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";

const ids = (list: unknown, limit: number): list is string[] =>
  Array.isArray(list) &&
  list.length <= limit &&
  list.every((id) => typeof id === "string" && EVENT_ID.test(id));

type Claimed = {
  out_player: string;
  out_user: string;
  out_lease: string;
  out_item: Notification;
};

async function finish(leases: string[], delivered: boolean) {
  if (!leases.length) return;
  const { error } = await db().rpc("finish_server_deliveries", {
    p_leases: leases,
    p_delivered: delivered,
  });
  if (error) throw new Error(`finish game deliveries: ${error.message}`);
}

/** Messages for everybody who is in the game now, one request for the whole server. */
export async function POST(req: NextRequest) {
  if (!notificationsEnabled()) return new Response(null, { status: 404 });
  const raw = await req.text();
  const auth = await authenticateBridge(req, raw, "general");
  if (isAuthError(auth)) return auth;
  let input: { players?: unknown; acknowledged?: unknown } | null;
  try {
    input = JSON.parse(raw);
  } catch {
    return bridgeJson({ error: "ERR_BAD_REQUEST" }, 400);
  }
  const players = input?.players;
  const shown = input?.acknowledged ?? [];
  if (!ids(players, 200) || !ids(shown, 100))
    return bridgeJson({ error: "ERR_BAD_REQUEST" }, 400);

  await finish(shown, true);
  const { data, error } = await db().rpc("claim_server_deliveries", {
    p_players: players,
  });
  if (error) throw new Error(`claim game deliveries: ${error.message}`);
  const claimed = data as Claimed[];

  const settings = new Map(
    await Promise.all(
      [...new Set(claimed.map((c) => c.out_user))].map(
        async (userId) =>
          [
            userId,
            await Promise.all([
              notificationPreferences(userId),
              mutedScopes(userId),
            ]),
          ] as const,
      ),
    ),
  );
  const unwanted: string[] = [];
  const deliveries = await Promise.all(
    claimed.map(async ({ out_player, out_user, out_lease, out_item: item }) => {
      const [prefs, muted] = settings.get(out_user)!;
      const viewer: Viewer = {
        userId: out_user,
        cls: "member",
        canPublish: true,
        canModerate: false,
      };
      const target = visibleOnChannel(item, prefs, muted, "minecraft")
        ? await notificationTarget(item, viewer)
        : null;
      const sms =
        target && item.kind === "sms"
          ? await smsMessage(out_user, item.target_id, true)
          : null;
      if (!target || muted.has(target.scope) || (item.kind === "sms" && !sms)) {
        unwanted.push(out_lease);
        return null;
      }
      const base = { player: out_player, lease: out_lease };
      const code = achievementOf(item);
      return sms
        ? {
            ...base,
            from: sms.sender,
            look: gameLook(sms.look),
            text: sms.body,
          }
        : {
            ...base,
            text: `${notificationLabels[item.kind] ?? "MineOrt"}: ${target.title}`,
            url: new URL(target.href, process.env.APP_URL || req.nextUrl.origin)
              .href,
            // a heavy achievement is told to the whole server
            ...(isFeat(code) && {
              feat: FEATS[code].title,
              color: FEATS[code].ink[1],
            }),
          };
    }),
  );
  await finish(unwanted, false);
  return bridgeJson({ deliveries: deliveries.filter(Boolean) });
}
