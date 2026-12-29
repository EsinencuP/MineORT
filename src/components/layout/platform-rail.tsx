import Link from "next/link";
import { connection } from "next/server";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { getCurrentUser } from "@/lib/auth/current-user";
import { railMenu } from "@/lib/menu";
import { safely } from "@/lib/safe";
import { getPublicServerInfo } from "@/lib/site/server-status";
import { authorsOf } from "@/lib/social/authors";
import { RailLinks } from "./rail-links";
import { ThemeToggle } from "./theme-toggle";

function Logo() {
  return (
    <Link
      href="/"
      aria-label="MineOrt V: на главную"
      className="flex min-h-11 items-center gap-2.5 md:max-xl:justify-center xl:px-2"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-160.webp" alt="" width={36} height={36} />
      <span className="font-display text-xl leading-none md:max-xl:hidden">
        MineOrt<span className="text-accent"> V</span>
      </span>
    </Link>
  );
}

/** Navigation of the platform: a panel on the left, icons only on a tablet, a bar below on a phone. */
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
  const items = railMenu();
  const account = (
    <Link
      href={user ? "/dashboard" : "/login"}
      className="hover:bg-well flex min-h-11 items-center gap-2.5 rounded-xl text-sm font-semibold md:max-xl:flex-col md:max-xl:justify-center md:max-xl:gap-1 md:max-xl:text-[11px] xl:px-2"
    >
      {user && <MinecraftAvatar nick={nick} size={32} />}
      <span className={user ? "max-md:hidden" : "max-md:px-2"}>
        {user ? "Кабинет" : "Войти"}
      </span>
      {user && <span className="sr-only md:hidden">Личный кабинет</span>}
    </Link>
  );
  return (
    <>
      <header className="site-chrome border-line flex min-h-14 items-center justify-between border-b px-4 md:hidden">
        <Logo />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {account}
        </div>
      </header>
      <aside className="site-chrome border-line sticky top-0 hidden h-dvh flex-col gap-4 overflow-y-auto border-r px-1.5 py-4 md:flex xl:px-3">
        <Logo />
        <RailLinks items={items} />
        <div className="mt-auto grid gap-3 md:max-xl:justify-items-center">
          {server?.status === "online" && server.players !== null && (
            <p
              className="text-ink-muted flex items-center gap-2 text-sm xl:px-2"
              title="Сейчас на сервере"
            >
              <span aria-hidden="true" className="bg-brand-600 size-2" />
              <span className="md:max-xl:sr-only">В игре:</span>{" "}
              {server.players}
              {server.maxPlayers ? ` из ${server.maxPlayers}` : ""}
            </p>
          )}
          {account}
          <ThemeToggle />
        </div>
      </aside>
      <RailLinks items={items} dock />
    </>
  );
}
