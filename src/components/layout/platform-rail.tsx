import Link from "next/link";
import { connection } from "next/server";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isEnabled } from "@/lib/flags";
import { railMenu } from "@/lib/menu";
import { safely } from "@/lib/safe";
import { getPublicServerInfo } from "@/lib/site/server-status";
import { authorsOf } from "@/lib/social/authors";
import { RailDock, RailLinks } from "./rail-links";
import { ThemeToggle } from "./theme-toggle";

function Logo() {
  return (
    <Link
      href="/"
      aria-label="MineOrt V: на главную"
      className="wide:justify-start wide:px-2 flex min-h-11 items-center justify-center gap-2.5"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-160.webp" alt="" width={36} height={36} />
      <span className="rail-name font-display text-xl leading-none">
        MineOrt<span className="text-accent"> V</span>
      </span>
    </Link>
  );
}

/**
 * The only navigation of the platform and of the map: a panel on the left with every page (narrow,
 * with small captions, on a tablet and beside the map), and a bar at the bottom of a phone.
 */
export async function PlatformRail() {
  await connection();
  const [user, server] = await Promise.all([
    getCurrentUser().catch(() => null),
    safely("server status", getPublicServerInfo, null),
  ]);
  const names = user
    ? await safely("rail nickname", () => authorsOf([user.userId]), null)
    : null;
  const nick = user && names?.get(user.userId)?.nick;
  const { groups, cabinet } = railMenu();
  if (user?.site_role === "admin" || user?.site_role === "moderator") {
    groups.push({
      label: "Управление",
      items: [{ label: "Админ-панель", href: "/admin", icon: "crown" }],
    });
  }
  const links = {
    groups,
    cabinet: user ? cabinet : undefined,
    bell: !!user && isEnabled("ff_community_notifications"),
  };
  const accountHref = user ? "/dashboard" : "/login";
  return (
    <>
      <header className="site-chrome phone-header border-line flex min-h-14 items-center justify-between border-b px-4 md:hidden">
        <Logo />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Link
            href={accountHref}
            aria-label="Мой кабинет"
            className="flex min-h-11 items-center text-sm font-semibold"
          >
            {user ? (
              <MinecraftAvatar nick={nick} size={32} />
            ) : (
              <span className="px-2">Мой кабинет</span>
            )}
          </Link>
        </div>
      </header>
      <aside className="site-chrome border-line wide:px-3 sticky top-0 hidden h-dvh flex-col gap-3 border-r px-1.5 py-3 md:flex">
        <Logo />
        <RailLinks {...links} />
        <div className="border-line wide:justify-items-stretch grid justify-items-center gap-1 border-t pt-2">
          {server?.status === "online" && server.players !== null && (
            <p
              className="text-ink-muted wide:px-2 wide:text-sm flex items-center gap-2 text-xs"
              title="Сейчас на сервере"
            >
              <span aria-hidden="true" className="bg-brand-600 size-2" />
              <span className="wide:not-sr-only sr-only">В игре:</span>{" "}
              {server.players}
              {server.maxPlayers ? ` из ${server.maxPlayers}` : ""}
            </p>
          )}
          <div className="wide:flex-row wide:justify-between flex flex-col items-center gap-1">
            <Link
              href={accountHref}
              className="hover:bg-well wide:flex-1 wide:flex-row wide:justify-start wide:gap-2.5 wide:px-2 wide:text-sm flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold"
            >
              {user && <MinecraftAvatar nick={nick} size={32} />}
              Мой кабинет
            </Link>
            <ThemeToggle />
          </div>
        </div>
      </aside>
      <RailDock
        {...links}
        account={
          <Link
            href={accountHref}
            className="flex min-h-11 items-center gap-2.5 font-semibold"
          >
            {user && <MinecraftAvatar nick={nick} size={32} />}
            Мой кабинет
          </Link>
        }
      />
    </>
  );
}
