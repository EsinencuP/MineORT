"use client";

import Link from "next/link";
import type { ReactNode } from "react";

/** Opening a notification marks it as read; the page opens without waiting for that. */
export function OpenLink({
  id,
  unread,
  href,
  children,
}: {
  id: string;
  unread: boolean;
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group block min-w-0"
      onClick={() =>
        unread && navigator.sendBeacon("/api/notifications/read", id)
      }
    >
      {children}
    </Link>
  );
}
