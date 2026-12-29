import { connection } from "next/server";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isEnabled } from "@/lib/flags";
import { CABINET, visibleMenu } from "@/lib/menu";
import { safely } from "@/lib/safe";
import { getPublicServerInfo } from "@/lib/site/server-status";
import { authorsOf } from "@/lib/social/authors";
import { Navigation } from "./navigation";

/** Finds out who looks at the site and gives the navigation its pages. */
export async function PlatformRail() {
  await connection();
  const [user, server] = await Promise.all([
    getCurrentUser().catch(() => undefined),
    safely("server status", getPublicServerInfo, null),
  ]);
  const names = user
    ? await safely("rail nickname", () => authorsOf([user.userId]), null)
    : null;
  const staff = user?.site_role === "admin" || user?.site_role === "moderator";
  const blocks = visibleMenu().filter(
    (block) => user !== null || block.children[0].href !== CABINET,
  );
  if (staff)
    blocks.splice(-1, 0, {
      label: "Управление",
      href: "/admin",
      icon: "crown",
      children: [{ label: "Управление", href: "/admin", icon: "crown" }],
    });
  return (
    <Suspense>
      <Navigation
        blocks={blocks}
        account={user && { nick: names?.get(user.userId)?.nick ?? null }}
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
