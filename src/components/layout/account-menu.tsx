"use client";

import Link from "next/link";
import { useCallback, useId, useRef, useState } from "react";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { Icon, type IconName } from "@/components/ui/icon";
import { useDismiss } from "@/components/ui/use-dismiss";
import { INBOX, type MenuItem } from "@/lib/menu";
import { ThemeSwitch } from "./theme-toggle";

export type Account = {
  /** The nickname, or how the player is called without one. */
  name: string;
  nick: string | null;
  /** "Администратор", "Модератор" or "Игрок". */
  role: string;
  /** The way to the own page among the players. */
  profile: string | null;
  staff: boolean;
};

const GROUP = "bg-well rounded-[0.875rem] p-1";
const LINE =
  "hover:bg-surface aria-[current=page]:bg-surface aria-[current=page]:font-semibold rounded-btn flex min-h-11 w-full items-center gap-3 px-3 font-medium";

function Line({
  href,
  icon,
  label,
  current,
}: {
  href: string;
  icon: IconName;
  label: string;
  current?: boolean;
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={current ? "page" : undefined}
        className={LINE}
      >
        <Icon name={icon} className="text-ink-muted" />
        {label}
      </Link>
    </li>
  );
}

/** The face of the player: opens everything that is theirs. */
export function AccountMenu({
  account,
  pages,
  current,
  up = false,
  opened = false,
}: {
  account: Account;
  /** The own pages that are switched on. */
  pages: MenuItem[];
  current?: MenuItem;
  /** Stands at the bottom of the side panel, so the card opens over it, with the name beside the face. */
  up?: boolean;
  opened?: boolean;
}) {
  const [open, setOpen] = useState(opened);
  const root = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, root, close);
  const own = pages.filter((page) => page.href !== INBOX);
  const settings = own.at(-1);
  return (
    <div ref={root} className={`relative ${up ? "wide:flex-1 min-w-0" : ""}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        title={account.name}
        onClick={() => setOpen(!open)}
        className={`rounded-btn flex min-h-11 min-w-11 items-center justify-center gap-2.5 ${
          up
            ? `hover:bg-well wide:w-full wide:justify-start wide:px-2 ${open ? "bg-well" : ""}`
            : ""
        }`}
      >
        <MinecraftAvatar
          nick={account.nick}
          size={32}
          className="rounded-chip"
        />
        <span className="sr-only">Мой аккаунт</span>
        {up && (
          <>
            <span
              aria-hidden="true"
              className="wide:block hidden min-w-0 flex-1 truncate text-left font-semibold"
            >
              {account.name}
            </span>
            <Icon
              name="chevron-down"
              size={16}
              className={`wide:block text-ink-muted hidden ${open ? "" : "rotate-180"}`}
            />
          </>
        )}
      </button>
      {open && (
        <div
          id={id}
          // a press on a link closes the card, the switch of the theme leaves it
          onClick={(e) => (e.target as Element).closest("a") && close()}
          className={`bg-surface text-ink border-line absolute z-30 w-[min(18.5rem,calc(100vw-2rem))] rounded-[1.25rem] border p-3 shadow-2xl ${
            up ? "bottom-full left-0 mb-2" : "top-full right-0 mt-1"
          }`}
        >
          <div className="flex items-center gap-3 px-1.5 pt-1 pb-3">
            <MinecraftAvatar
              nick={account.nick}
              size={44}
              className="ring-brand-500 ring-offset-surface rounded-btn ring-2 ring-offset-2"
            />
            <div className="min-w-0">
              <p className="truncate text-lg leading-tight font-semibold">
                {account.name}
              </p>
              <p className="text-ink-muted text-sm">{account.role}</p>
            </div>
          </div>
          {!account.nick && (
            <Link
              href="/onboarding/minecraft"
              className="bg-brand-50 hover:bg-brand-100 mb-2 flex min-h-12 items-center gap-3 rounded-[0.875rem] px-4 font-semibold"
            >
              <Icon name="play" className="text-brand-700" />
              Указать ник и начать
            </Link>
          )}
          <div className="grid gap-2">
            {(account.profile || own.length > 1) && (
              <ul className={GROUP}>
                {account.profile && (
                  <Line
                    href={account.profile}
                    icon="user"
                    label="Мой профиль"
                  />
                )}
                {own.slice(0, -1).map((page) => (
                  <Line
                    key={page.href}
                    href={page.href}
                    icon={page.icon}
                    label={page.label}
                    current={page === current}
                  />
                ))}
              </ul>
            )}
            <ul className={GROUP}>
              {settings && (
                <Line
                  href={settings.href}
                  icon={settings.icon}
                  label={settings.label}
                  current={settings === current}
                />
              )}
              {account.staff && (
                <Line href="/admin" icon="crown" label="Управление" />
              )}
              <li>
                <ThemeSwitch className={LINE} />
              </li>
            </ul>
            <form action="/api/auth/logout" method="post">
              <button className="bg-danger-bg text-danger flex min-h-11 w-full items-center gap-3 rounded-[0.875rem] px-4 font-semibold hover:brightness-95">
                <Icon name="logout" />
                Выйти
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
