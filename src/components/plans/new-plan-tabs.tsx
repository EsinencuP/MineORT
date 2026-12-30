"use client";

import { useRouter } from "next/navigation";
import { TabLinks } from "@/components/ui/tab-links";

/** A new plan has a day, or goes on without one: the two forms are neighbours and share the name. */
export function NewPlanTabs({ current }: { current: "event" | "project" }) {
  const router = useRouter();
  return (
    <div
      onClickCapture={(e) => {
        const link = (e.target as Element).closest("a");
        const title = document.querySelector<HTMLInputElement>(
          'form input[name="title"]',
        )?.value;
        if (!link || !title || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        e.stopPropagation();
        router.push(`${link.pathname}?title=${encodeURIComponent(title)}`);
      }}
    >
      <TabLinks
        label="Какой план"
        className="mb-4"
        items={[
          {
            label: "Событие, есть день",
            href: "/social/calendar/new",
            current: current === "event",
          },
          {
            label: "Проект, без даты",
            href: "/social/projects/new",
            current: current === "project",
          },
        ]}
      />
    </div>
  );
}
