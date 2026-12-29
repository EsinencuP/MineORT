import { redirect } from "next/navigation";
import { InboxView } from "@/components/notifications/inbox-view";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import {
  inbox,
  mutedScopes,
  notificationPreferences,
} from "@/lib/community/notifications";
import { requireFlag } from "@/lib/flags";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Входящие" };

export default async function MiniAppInbox({
  searchParams,
}: PageProps<"/tg/inbox">) {
  await requireFlag("ff_community_notifications");
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/tg?to=%2Ftg%2Finbox");
  const [sp, preferences, muted] = await Promise.all([
    searchParams,
    notificationPreferences(viewer.userId),
    mutedScopes(viewer.userId),
  ]);
  const items = await inbox(viewer, preferences, muted);
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-[1.6rem] leading-tight">Входящие</h1>
        <ButtonLink
          href="/dashboard/notifications/settings"
          variant="secondary"
          className="min-h-11 px-4 text-sm"
        >
          Настроить
        </ButtonLink>
      </div>
      <div className="mb-4 empty:hidden">
        <Notice error={sp.error} ok={sp.ok} okTexts={{}} />
      </div>
      <InboxView items={items} canReply={viewer.canPublish} back="/tg/inbox" />
    </>
  );
}
