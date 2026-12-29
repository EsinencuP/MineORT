import type { NextRequest } from "next/server";
import { markRead, notificationsEnabled } from "@/lib/community/notifications";
import { EVENT_ID } from "@/lib/social/events";
import { getViewer } from "@/lib/social/viewer";

/** Sent by the browser while the page of a notification opens (navigator.sendBeacon). */
export async function POST(req: NextRequest) {
  if (
    !notificationsEnabled() ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return new Response(null, { status: 404 });
  const id = await req.text();
  const { userId } = await getViewer();
  if (userId && EVENT_ID.test(id)) await markRead(userId, id);
  return new Response(null, { status: 204 });
}
