"use client";

import { usePathname } from "next/navigation";
import { TabLinks } from "@/components/ui/tab-links";

/** The pages of the administration, on every one of them. */
export function AdminNav({
  links,
}: {
  links: { href: string; label: string }[];
}) {
  const path = usePathname();
  return (
    <TabLinks
      label="Администрация"
      className="mb-5"
      items={links.map((l) => ({
        ...l,
        current: path === l.href || path.startsWith(`${l.href}/`),
      }))}
    />
  );
}
