"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TABS, tabOf } from "@/lib/miniapp/paths";

/** The tabs of the Mini App at the bottom of the screen. */
export function MiniDock({
  unread = 0,
  current,
}: {
  unread?: number;
  /** For the previews, whose address is not the one of a tab. */
  current?: number;
}) {
  const here = tabOf(usePathname());
  const active = current ?? here;
  return (
    <nav
      aria-label="Разделы приложения"
      className="platform mini-dock border-line bg-surface text-ink fixed inset-x-0 bottom-0 z-20 border-t"
    >
      <ul className="mx-auto grid max-w-2xl auto-cols-fr grid-flow-col">
        {TABS.map((tab, n) => (
          <li key={tab.href}>
            <Link
              href={tab.href}
              aria-current={n === active ? "page" : undefined}
              className="text-ink-muted aria-[current=page]:text-ink aria-[current=page]:border-brand-600 relative flex min-h-15 flex-col items-center justify-center gap-1 border-t-[3px] border-transparent text-[11px] font-semibold"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/map/ui/markers/${tab.icon}.png`}
                alt=""
                width={24}
                height={24}
                className="pixelated"
              />
              {tab.label}
              {tab.href === "/tg/inbox" && unread > 0 && (
                <span className="bg-danger text-on-danger absolute top-1 left-1/2 ml-2 min-w-5 rounded-full px-1 text-center text-[11px] leading-5">
                  {unread > 99 ? "99+" : unread}
                  <span className="sr-only"> непрочитанных</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
