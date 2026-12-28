import type { NextRequest } from "next/server";
import { markerLinks } from "@/lib/map/marker-links";
import { getMarkerViewer } from "@/lib/map/markers";
import { answer, guard } from "../../respond";

export const dynamic = "force-dynamic";

/** GET what the site has about this place: builds, projects, events, the encyclopedia. */
export async function GET(
  req: NextRequest,
  ctx: RouteContext<"/api/map/markers/[id]/links">,
) {
  const off = guard(req, false);
  if (off) return off;
  const { id } = await ctx.params;
  return answer(async () => markerLinks(await getMarkerViewer(), id));
}
