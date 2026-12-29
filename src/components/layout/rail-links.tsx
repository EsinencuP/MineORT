"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import type { MenuItem } from "@/lib/menu";
import { activeIndex } from "@/lib/nav/active";

function Links({ items, dock }: { items: MenuItem[]; dock: boolean }) {
  const current = activeIndex(items, usePathname(), useSearchParams());
  return (
    <ul
      className={
        dock ? "grid auto-cols-fr grid-flow-col" : "flex flex-col gap-1"
      }
    >
      {items.map((item, n) => (
        <li key={item.href}>
          <Link
            href={item.href}
            aria-current={n === current ? "page" : undefined}
            className={
              dock
                ? "text-ink-muted aria-[current=page]:text-ink aria-[current=page]:border-brand-600 flex min-h-15 flex-col items-center justify-center gap-1 border-t-[3px] border-transparent text-[11px] font-semibold"
                : "hover:bg-well aria-[current=page]:bg-brand-50 flex items-center rounded-xl font-semibold md:max-xl:min-h-15 md:max-xl:flex-col md:max-xl:justify-center md:max-xl:gap-1 md:max-xl:text-[11px] xl:min-h-11.5 xl:gap-3 xl:px-3"
            }
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/map/ui/markers/${item.icon}.png`}
              alt=""
              width={24}
              height={24}
              className="pixelated"
            />
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function RailLinks({
  items,
  dock = false,
}: {
  items: MenuItem[];
  dock?: boolean;
}) {
  return (
    <nav
      aria-label="Главное меню"
      className={
        dock
          ? "site-chrome border-line bg-surface fixed inset-x-0 bottom-0 z-20 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
          : undefined
      }
    >
      <Suspense>
        <Links items={items} dock={dock} />
      </Suspense>
    </nav>
  );
}
