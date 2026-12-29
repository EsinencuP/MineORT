import { NextResponse, type NextRequest } from "next/server";
import {
  framedSessionCookie,
  SESSION_COOKIE,
  sessionCookie,
} from "@/lib/auth/session-policy";
import { signIn } from "@/lib/auth/sign-in";
import {
  clientIp,
  findUserByTelegramId,
  logSecurityEvent,
  resolveSession,
  withinRateLimit,
} from "@/lib/auth/store";
import { checkInitData } from "@/lib/auth/telegram-miniapp";
import { flagGuard } from "@/lib/flags";

export const dynamic = "force-dynamic";

const answer = (body: object, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

/**
 * The Mini App signs in when it opens. Telegram signs the data, so there is no login page; a session
 * of the same person is kept, a session of somebody else is replaced.
 */
export async function POST(req: NextRequest) {
  const off = flagGuard("ff_telegram_miniapp");
  if (off) return off;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return answer({ error: "not_configured" }, 503);
  // JSON from another site needs a preflight, which this route does not answer
  if (
    req.headers.get("sec-fetch-site") === "cross-site" ||
    !(req.headers.get("content-type") ?? "").startsWith("application/json")
  )
    return answer({ error: "invalid" }, 403);
  const ip = clientIp(req.headers);
  if (!(await withinRateLimit(`login_miniapp:${ip ?? "unknown"}`, 60, 30)))
    return answer({ error: "rate_limited" }, 429);

  const body = (await req.json().catch(() => null)) as {
    initData?: unknown;
    framed?: unknown;
  } | null;
  const profile =
    typeof body?.initData === "string"
      ? checkInitData(body.initData, token)
      : null;
  if (!profile) {
    await logSecurityEvent({ type: "login_invalid_miniapp", ip });
    return answer({ error: "invalid" }, 401);
  }

  const cookie = req.cookies.get(SESSION_COOKIE)?.value;
  const [current, known] = await Promise.all([
    cookie ? resolveSession(cookie) : null,
    findUserByTelegramId(profile.telegramId),
  ]);
  if (current && current.userId === known) return answer({ changed: false });

  const result = await signIn(profile, {
    ip,
    userAgent: req.headers.get("user-agent"),
  });
  if (!result.ok)
    return answer({ error: "blocked", reason: result.blocked?.reason }, 403);
  const res = answer({ changed: true });
  res.cookies.set(
    SESSION_COOKIE,
    result.token,
    body?.framed === true ? framedSessionCookie() : sessionCookie(),
  );
  return res;
}
