"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { MenuItem } from "@/lib/menu";
import { activeIndex } from "@/lib/nav/active";

/** The pages of one section. `current` is null while the address is not known yet. */
export function TabRow({
  items,
  current,
}: {
  items: MenuItem[];
  current: number | null;
}) {
  return (
    <ul className="flex min-w-0 flex-1 flex-wrap gap-1">
      {items.map((item, n) => (
        <li key={item.href}>
          <Link
            href={item.href}
            aria-current={n === current ? "page" : undefined}
            className={`flex min-h-11 items-center rounded-full px-3.5 text-sm whitespace-nowrap transition-colors ${
              n === current
                ? "bg-brand-600 text-on-brand font-semibold"
                : "hover:bg-brand-50"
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
