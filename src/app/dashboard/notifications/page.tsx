import { notFound, redirect } from "next/navigation";
import { InboxView } from "@/components/notifications/inbox-view";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import {
  inbox,
  mutedScopes,
  notificationPreferences,
  notificationsEnabled,
} from "@/lib/community/notifications";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Уведомления" };

export default async function NotificationsPage({
  searchParams,
}: PageProps<"/dashboard/notifications">) {
  if (!notificationsEnabled()) notFound();
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login?return_to=%2Fdashboard%2Fnotifications");
  const [preferences, muted, sp] = await Promise.all([
    notificationPreferences(viewer.userId),
    mutedScopes(viewer.userId),
    searchParams,
  ]);
  const items = await inbox(viewer, preferences, muted);
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8">
      <Breadcrumbs
        items={[
          { label: "Личный кабинет", href: "/dashboard" },
          { label: "Уведомления" },
        ]}
      />
      <div className="mt-3 mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] leading-tight">
          Уведомления
        </h1>
        <ButtonLink
          href="/dashboard/notifications/settings"
          variant="secondary"
        >
          Настроить
        </ButtonLink>
      </div>
      <div className="mb-4 empty:hidden">
        <Notice error={sp.error} ok={sp.ok} okTexts={{}} />
      </div>
      <InboxView
        items={items}
        canReply={viewer.canPublish}
        back="/dashboard/notifications"
      />
    </div>
  );
}
