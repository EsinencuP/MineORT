import { redirect } from "next/navigation";
import { EventsTab } from "@/components/miniapp/views";
import { Notice } from "@/components/ui/notice";
import { requireFlag } from "@/lib/flags";
import { listUpcoming } from "@/lib/social/events";
import { getViewer } from "@/lib/social/viewer";
import { EVENT_OK } from "../ok-texts";

export const metadata = { title: "События" };

export default async function MiniAppEvents({
  searchParams,
}: PageProps<"/tg/events">) {
  await requireFlag("ff_p1b_social");
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/tg?to=%2Ftg%2Fevents");
  const [sp, events] = await Promise.all([
    searchParams,
    listUpcoming(viewer, 30),
  ]);
  return (
    <>
      <div className="mb-4 empty:hidden">
        <Notice error={sp.error} ok={sp.ok} okTexts={EVENT_OK} />
      </div>
      <EventsTab events={events} canCreate={viewer.canPublish} />
    </>
  );
}
