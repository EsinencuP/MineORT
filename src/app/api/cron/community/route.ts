import {
  deliverGroupPosts,
  deliverTelegramNotifications,
} from "@/lib/community/delivery";
import {
  closeWeek,
  maintainWaitlists,
  notificationsEnabled,
} from "@/lib/community/notifications";
import { watchHealth } from "@/lib/ops/alerts";
import { isCronRequest, runJob } from "@/lib/ops/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Every minute, called by Supabase Cron: event queues, Telegram delivery, alerts. */
export async function GET(request: Request) {
  if (!isCronRequest(request)) return new Response(null, { status: 404 });
  const result = await runJob("site_minute", {
    // Offers of free places create notifications, so they go before the delivery.
    community: async () => {
      await maintainWaitlists();
      if (!notificationsEnabled()) return 0;
      await closeWeek();
      return deliverTelegramNotifications();
    },
    group: async () => (notificationsEnabled() ? deliverGroupPosts() : 0),
    health: watchHealth,
  });
  return Response.json(result.details, {
    status: result.ok ? 200 : 500,
    headers: { "Cache-Control": "no-store" },
  });
}
