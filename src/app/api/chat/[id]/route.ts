import type { NextRequest } from "next/server";
import { removeChatMessage } from "@/lib/community/chat";
import { foreignWrite } from "@/lib/http/same-site";
import { SocialError } from "@/lib/social/errors";
import { forMember } from "../respond";

/** DELETE takes a message away: one's own, or any for the staff. */
export async function DELETE(
  req: NextRequest,
  ctx: RouteContext<"/api/chat/[id]">,
) {
  const off = foreignWrite(req);
  if (off) return off;
  const { id } = await ctx.params;
  return forMember(async (viewer) => {
    if (!/^\d{1,15}$/.test(id)) throw new SocialError("chat_not_found");
    await removeChatMessage(viewer, Number(id));
  });
}
