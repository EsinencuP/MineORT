import { purgeExpiredTrails } from "@/lib/map/trails";
import { watchHealth } from "@/lib/ops/alerts";
import { isCronRequest, runJob } from "@/lib/ops/jobs";
import { purgeExpiredMedia, purgeStaleIncoming } from "@/lib/social/media";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Daily, called by Vercel Cron: files and Atlas trail points past their retention. It also looks at
 * the other jobs, because it does not depend on Supabase Cron and notices when that one stops.
 */
export async function GET(request: Request) {
  if (!isCronRequest(request)) return new Response(null, { status: 404 });
  const result = await runJob("site_daily", {
    purged: () => purgeExpiredMedia(),
    incoming: () => purgeStaleIncoming(),
    trails: () => purgeExpiredTrails(),
    health: watchHealth,
  });
  return Response.json(result.details, {
    status: result.ok ? 200 : 500,
    headers: { "Cache-Control": "no-store" },
  });
}
