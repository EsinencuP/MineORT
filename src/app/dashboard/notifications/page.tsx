import { notFound, redirect } from "next/navigation";
import { InboxView, ReadAll } from "@/components/notifications/inbox-view";
import { ButtonLink } from "@/components/ui/button";
import { Page, PageHead } from "@/components/ui/page";
import {
  inbox,
  mutedScopes,
  notificationPreferences,
  notificationsEnabled,
} from "@/lib/community/notifications";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Уведомления" };

const HERE = "/dashboard/notifications";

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
    <Page narrow feedback={sp}>
      <PageHead
        title="Уведомления"
        action={
          <>
            {items.some((item) => !item.read_at) && <ReadAll back={HERE} />}
            <ButtonLink href={`${HERE}/settings`} variant="ghost">
              Настроить
            </ButtonLink>
          </>
        }
      />
      <InboxView items={items} canReply={viewer.canPublish} back={HERE} />
    </Page>
  );
}
