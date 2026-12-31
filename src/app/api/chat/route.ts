import type { NextRequest } from "next/server";
import { readChat, say } from "@/lib/community/chat";
import { foreignWrite } from "@/lib/http/same-site";
import { forMember } from "./respond";

export const dynamic = "force-dynamic";

const number = (value: string | null) =>
  value && /^\d{1,15}$/.test(value) ? Number(value) : undefined;

/** GET /api/chat?after=7 or ?before=7: messages of the common chat. */
export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  return forMember(async () => ({
    messages: await readChat({
      newer: number(searchParams.get("after")),
      older: number(searchParams.get("before")),
    }),
  }));
}

/** POST says something: {text, operation}. */
export async function POST(req: NextRequest) {
  const off = foreignWrite(req);
  if (off) return off;
  const body = (await req.json().catch(() => null)) as {
    text?: unknown;
    operation?: unknown;
  } | null;
  return forMember(async (viewer) => ({
    message: await say(viewer.userId, "site", body?.text, body?.operation),
  }));
}
