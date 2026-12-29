import { NextResponse, type NextRequest } from "next/server";
import {
  OidcError,
  exchangeCode,
  verifyIdToken,
} from "@/lib/auth/telegram-oidc";
import { signIn } from "@/lib/auth/sign-in";
import {
  clientIp,
  consumeLoginState,
  logSecurityEvent,
  withinRateLimit,
} from "@/lib/auth/store";
import {
  BLOCKED_COOKIE,
  LOGIN_STATE_COOKIE,
  SESSION_COOKIE,
  sessionCookie,
} from "@/lib/auth/session-policy";

export const dynamic = "force-dynamic";

function back(req: NextRequest, error: string) {
  const base = process.env.APP_URL ?? req.nextUrl.origin;
  const res = NextResponse.redirect(new URL(`/login?error=${error}`, base));
  res.cookies.delete(LOGIN_STATE_COOKIE);
  return res;
}

export async function GET(req: NextRequest) {
  const botId = process.env.TELEGRAM_BOT_ID;
  const secret = process.env.TELEGRAM_CLIENT_SECRET;
  const appUrl = process.env.APP_URL;
  if (!botId || !secret || !appUrl) return back(req, "not_configured");

  const ip = clientIp(req.headers);
  // Limit: 10 login attempts per minute per IP (TC-AUTH-04a).
  if (!(await withinRateLimit(`login_cb:${ip ?? "unknown"}`, 60, 10))) {
    await logSecurityEvent({ type: "login_rate_limited", ip });
    return back(req, "rate_limited");
  }

  const params = req.nextUrl.searchParams;
  const state = params.get("state");
  const code = params.get("code");

  // Widget cancelled by the user: nothing is created.
  if (params.get("error")) {
    if (state) await consumeLoginState(state);
    return back(req, "cancelled");
  }
  if (!state || !code) return back(req, "invalid");

  // The state must come back with the browser that started the login (login CSRF).
  if (req.cookies.get(LOGIN_STATE_COOKIE)?.value !== state) {
    await consumeLoginState(state);
    await logSecurityEvent({ type: "login_state_cookie_mismatch", ip });
    return back(req, "invalid");
  }

  // Single use: a replayed or unknown state is rejected here.
  const saved = await consumeLoginState(state);
  if (!saved) {
    await logSecurityEvent({ type: "login_state_invalid_or_replayed", ip });
    return back(req, "invalid");
  }

  try {
    const idToken = await exchangeCode({
      botId,
      clientSecret: secret,
      code,
      codeVerifier: saved.code_verifier,
      redirectUri: `${appUrl}/api/auth/telegram/callback`,
    });
    const profile = await verifyIdToken(idToken, { botId, nonce: saved.nonce });
    const result = await signIn(profile, {
      ip,
      userAgent: req.headers.get("user-agent"),
    });
    if (!result.ok) {
      const res = back(req, "blocked");
      // The blocked person sees the reason and a contact on the login page (SC-AUTH-06).
      if (result.blocked)
        res.cookies.set(
          BLOCKED_COOKIE,
          encodeURIComponent(JSON.stringify(result.blocked)),
          {
            httpOnly: true,
            sameSite: "lax",
            path: "/",
            maxAge: 600,
            secure: process.env.NODE_ENV === "production",
          },
        );
      return res;
    }
    const target = new URL(saved.return_to, appUrl);
    if (target.origin !== new URL(appUrl).origin) return back(req, "invalid");
    const res = NextResponse.redirect(target);
    res.cookies.delete(LOGIN_STATE_COOKIE);
    res.cookies.set(SESSION_COOKIE, result.token, sessionCookie());
    return res;
  } catch (e) {
    if (e instanceof OidcError) {
      await logSecurityEvent({
        type: "login_invalid_token",
        ip,
        details: { reason: e.code },
      });
      return back(req, "invalid");
    }
    throw e;
  }
}
