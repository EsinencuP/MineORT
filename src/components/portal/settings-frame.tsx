import type { ReactNode } from "react";
import { Page } from "@/components/ui/page";
import { TabLinks } from "@/components/ui/tab-links";
import { notificationsEnabled } from "@/lib/community/notifications";
import { isEnabled } from "@/lib/flags";
import { calendarEnabled } from "@/lib/social/events";

export type SettingsTab = "account" | "privacy" | "notifications" | "calendar";

/** All settings of a player: four pages that look like the tabs of one. */
export function SettingsFrame({
  current,
  feedback,
  okTexts,
  children,
}: {
  current: SettingsTab;
  feedback?: { ok?: string | string[]; error?: string | string[] };
  okTexts?: Record<string, string>;
  children: ReactNode;
}) {
  const tabs = [
    { id: "account", label: "Аккаунт", href: "/dashboard?tab=settings" },
    isEnabled("ff_p1a") && {
      id: "privacy",
      label: "Профиль и приватность",
      href: "/dashboard/privacy",
    },
    notificationsEnabled() && {
      id: "notifications",
      label: "Уведомления",
      href: "/dashboard/notifications/settings",
    },
    calendarEnabled() && {
      id: "calendar",
      label: "Календарь",
      href: "/dashboard/calendar",
    },
  ].filter((tab) => !!tab);
  return (
    <Page feedback={feedback} okTexts={okTexts}>
      <h1>Настройки</h1>
      <TabLinks
        label="Разделы настроек"
        className="mt-2 mb-5"
        items={tabs.map(({ id, ...tab }) => ({
          ...tab,
          current: id === current,
        }))}
      />
      {children}
    </Page>
  );
}
