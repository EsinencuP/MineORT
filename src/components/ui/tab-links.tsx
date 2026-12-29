import Link from "next/link";
import { TAB, TAB_ROW } from "./tab-styles";

export type TabLink = {
  href: string;
  label: string;
  current: boolean;
  count?: number;
};

/** Neighbouring pages, or views of one list, that look and work like tabs. */
export function TabLinks({
  label,
  items,
  className = "",
}: {
  label: string;
  items: TabLink[];
  className?: string;
}) {
  return (
    <nav aria-label={label} className={`${TAB_ROW} ${className}`}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.current ? "page" : undefined}
          className={TAB}
        >
          {item.label}
          {!!item.count && (
            <span className="text-ink-muted font-normal tabular-nums">
              {item.count}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
