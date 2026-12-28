import Link from "next/link";
import { Suspense } from "react";
import { isEnabled } from "@/lib/flags";
import { sectionOf } from "@/lib/menu";
import { MinecraftAvatar } from "./minecraft-avatar";
import { PortalTabs, TabRow } from "./portal-tabs";

/**
 * One row with the pages of the section you are in; the sections themselves are in the menu at the
 * top. A section with a single page has no row at all.
 */
export function SectionNav({ section }: { section: string }) {
  const found = sectionOf(section);
  if (!found?.children) return null;
  return (
    <nav
      aria-label={`Раздел «${found.label}»`}
      className="section-tabs mx-4 flex pt-1 sm:mx-8"
    >
      <Suspense fallback={<TabRow items={found.children} current={null} />}>
        <PortalTabs items={found.children} />
      </Suspense>
    </nav>
  );
}

/** The top of the cabinet: its pages, the bell and the profile menu. */
export function PortalNav({ nick }: { nick: string | null }) {
  const pages = sectionOf("/dashboard")?.children;
  return (
    <div className="mx-4 flex items-start gap-2 pt-1 sm:mx-8">
      {pages && (
        <nav
          aria-label="Раздел «Личный кабинет»"
          className="section-tabs min-w-0 flex-1"
        >
          <Suspense fallback={<TabRow items={pages} current={null} />}>
            <PortalTabs items={pages} />
          </Suspense>
        </nav>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {isEnabled("ff_community_notifications") && (
          <Link
            href="/dashboard/notifications"
            aria-label="Уведомления"
            className="border-line text-brand-700 hover:bg-brand-50 inline-flex size-11 items-center justify-center rounded-full border"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5"
              fill="currentColor"
              aria-hidden="true"
              shapeRendering="crispEdges"
            >
              <path d="M11 2h2v2h3v2h1v6h2v3h2v2H3v-2h2v-3h2V6h1V4h3zM10 19h4v2h-4z" />
            </svg>
          </Link>
        )}
        <details className="relative">
          <summary
            className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full"
            aria-label="Меню профиля"
          >
            <MinecraftAvatar nick={nick} size={40} />
          </summary>
          <div className="border-line bg-paper absolute right-0 z-30 mt-2 w-52 rounded-2xl border p-1.5 shadow-[var(--shadow-card)]">
            <Link
              href="/dashboard#settings"
              className="hover:bg-brand-50 flex min-h-11 items-center rounded-xl px-3 text-sm"
            >
              Настройки
            </Link>
            <form action="/api/auth/logout" method="post">
              <button
                type="submit"
                className="hover:bg-brand-50 flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm"
              >
                Выйти
              </button>
            </form>
          </div>
        </details>
      </div>
    </div>
  );
}
