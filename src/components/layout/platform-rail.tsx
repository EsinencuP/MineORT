import { connection } from "next/server";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isEnabled } from "@/lib/flags";
import { visibleAccount, visibleMenu } from "@/lib/menu";
import { safely } from "@/lib/safe";
import { getPublicServerInfo } from "@/lib/site/server-status";
import { authorsOf } from "@/lib/social/authors";
import { getViewer } from "@/lib/social/viewer";
import { Navigation } from "./navigation";

const ROLES = { admin: "Администратор", moderator: "Модератор" };

/** Finds out who looks at the site and gives the navigation its pages. */
export async function PlatformRail() {
  await connection();
  const [user, viewer, server] = await Promise.all([
    getCurrentUser().catch(() => undefined),
    safely("rail viewer", getViewer, null),
    safely("server status", getPublicServerInfo, null),
  ]);
  const me = user
    ? (
        await safely("rail nickname", () => authorsOf([user.userId]), null)
      )?.get(user.userId)
    : null;
  const role = user && ROLES[user.site_role as keyof typeof ROLES];
  return (
    <Suspense>
      <Navigation
        blocks={visibleMenu()}
        own={user ? visibleAccount() : []}
        account={
          user && {
            name: me?.name ?? "Игрок",
            nick: me?.nick ?? null,
            role: role ?? "Игрок",
            // only those who were let in have a page of their own
            profile:
              me?.nick && viewer?.canPublish && isEnabled("ff_p1a")
                ? `/players/${me.nick}`
                : null,
            staff: !!role,
          }
        }
        bell={!!user && isEnabled("ff_community_notifications")}
        online={
          server?.status === "online" && server.players !== null
            ? `${server.players}${server.maxPlayers ? ` из ${server.maxPlayers}` : ""}`
            : null
        }
      />
    </Suspense>
  );
}
