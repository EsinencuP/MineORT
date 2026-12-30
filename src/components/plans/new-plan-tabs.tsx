import { TabLinks } from "@/components/ui/tab-links";
import { isEnabled } from "@/lib/flags";

/** A new plan has a day, or goes on without one: the two forms are neighbours. */
export function NewPlanTabs({ current }: { current: "event" | "project" }) {
  if (!isEnabled("ff_p1b_social") || !isEnabled("ff_p1a")) return null;
  return (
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
  );
}
