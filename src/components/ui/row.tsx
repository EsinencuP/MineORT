import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";

/** A list of ways to other things in one frame. */
export function RowList({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <ul
      className={`border-line bg-surface divide-line rounded-card divide-y overflow-hidden border ${className}`}
    >
      {children}
    </ul>
  );
}

/** One thing in a list: what it is, its name, one quiet line. The whole row opens it. */
export function RowLink({
  href,
  icon,
  title,
  note,
  end,
}: {
  href: string;
  icon: IconName;
  title: ReactNode;
  note?: ReactNode;
  end?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="hover:bg-well flex min-h-14 items-center gap-3 px-4 py-2.5"
    >
      <Icon name={icon} size={24} className="text-ink-muted" />
      <span className="min-w-0 flex-1">
        <b className="line-clamp-2 leading-snug font-semibold break-words">
          {title}
        </b>
        {note && (
          <span className="text-ink-muted block text-sm break-words">
            {note}
          </span>
        )}
      </span>
      {end}
    </Link>
  );
}
