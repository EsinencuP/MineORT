import { NextResponse } from "next/server";
import { messageFor } from "@/lib/access/messages";
import { canReadChat, chatEnabled } from "@/lib/community/chat";
import { SocialError } from "@/lib/social/errors";
import { getViewer, type Viewer } from "@/lib/social/viewer";

export const noStore = { headers: { "Cache-Control": "no-store" } };

/** Runs something for a member of the server; everybody else gets a refusal. */
export async function forMember(
  work: (viewer: Viewer & { userId: string }) => Promise<unknown>,
) {
  if (!chatEnabled()) return new NextResponse(null, { status: 404 });
  const viewer = await getViewer();
  if (!viewer.userId)
    return NextResponse.json({ error: "sign in" }, { status: 401 });
  if (!canReadChat(viewer))
    return NextResponse.json({ error: "members only" }, { status: 403 });
  try {
    const answer = await work({ ...viewer, userId: viewer.userId });
    return NextResponse.json(answer ?? { ok: true }, noStore);
  } catch (e) {
    if (!(e instanceof SocialError)) throw e;
    return NextResponse.json(
      { error: e.code, message: messageFor(e.code) },
      { status: e.code === "chat_rate_limited" ? 429 : 400, ...noStore },
    );
  }
}
