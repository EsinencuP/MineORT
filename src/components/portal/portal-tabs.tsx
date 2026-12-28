"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { MenuItem } from "@/lib/menu";
import { activeIndex } from "@/lib/nav/active";

/** On a phone the row scrolls sideways: the open page must be in sight. */
const showTab = (tab: HTMLAnchorElement | null) =>
  tab?.scrollIntoView({ block: "nearest", inline: "center" });

/** The pages of one section. `current` is null while the address is not known yet. */
export function TabRow({
  items,
  current,
}: {
  items: MenuItem[];
  current: number | null;
}) {
  return (
    <ul className="flex min-w-0 flex-1 [scrollbar-width:none] gap-1 overflow-x-auto">
      {items.map((item, n) => (
        <li key={item.href}>
          <Link
            href={item.href}
            aria-current={n === current ? "page" : undefined}
            ref={n === current ? showTab : undefined}
            className={`flex min-h-11 items-center border-b-[3px] px-3.5 text-sm font-semibold whitespace-nowrap transition-colors ${
              n === current
                ? "border-brand-600"
                : "text-ink-muted hover:text-ink border-transparent"
            }`}
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * The current page is worked out from the address here, on the client, so the row can sit in the
 * shared layout of a section and keep up with navigation (audit N-03).
 */
export function PortalTabs({ items }: { items: MenuItem[] }) {
  return (
    <TabRow
      items={items}
      current={activeIndex(items, usePathname(), useSearchParams())}
    />
  );
}
