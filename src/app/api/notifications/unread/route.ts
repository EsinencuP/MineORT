import {
  notificationsEnabled,
  unreadCount,
} from "@/lib/community/notifications";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";

/** The number on the tab of the Mini App. */
export async function GET() {
  if (!notificationsEnabled()) return new Response(null, { status: 404 });
  const { userId } = await getViewer();
  return Response.json(
    { unread: userId ? await unreadCount(userId) : 0 },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
