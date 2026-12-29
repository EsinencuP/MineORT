import { NextResponse, type NextRequest } from "next/server";
import { isEnabled } from "@/lib/flags";
import { readMedia } from "@/lib/social/media";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Keep Storage credentials and URLs on the server. */
export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/media/[id]">,
) {
  if (!isEnabled("ff_p1a")) return new NextResponse(null, { status: 404 });
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new NextResponse(null, { status: 404 });
  const found = await readMedia(
    id,
    getViewer,
    req.nextUrl.searchParams.get("size") === "thumb",
  );
  if (!found) return new NextResponse(null, { status: 404 });
  const { file, open } = found;
  return new NextResponse(file.stream(), {
    headers: {
      "Content-Type": file.type || "image/webp",
      "Content-Length": String(file.size),
      // Open pictures stay in the browser and at the CDN for five minutes, so a hidden one is gone
      // soon; everything else is asked for every time.
      "Cache-Control": open ? "public, max-age=300" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
