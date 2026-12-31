import { withinRateLimit } from "@/lib/auth/store";
import { RealtimeUnconfigured, signToken } from "@/lib/map/realtime";
import { forMember } from "../respond";

export const dynamic = "force-dynamic";

/** Opens the live channel of the chat for ten minutes. Without it the page asks for news by itself. */
export async function GET() {
  return forMember(async (viewer) => {
    if (!(await withinRateLimit(`chat:token:${viewer.userId}`, 60, 10)))
      return { token: null };
    try {
      return await signToken(viewer.userId, { mo_chat: "1" });
    } catch (e) {
      if (e instanceof RealtimeUnconfigured) return { token: null };
      throw e;
    }
  });
}
