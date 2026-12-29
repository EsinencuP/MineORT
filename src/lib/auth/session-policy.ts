/** Session lifetime rules (US-E02-02, US-E02-07): pure, easy to test. */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days rolling
export const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours, not rolling
/** How long after its end a staff session may still go on as an ordinary one (see hasOutlivedStaffRights). */
export const STAFF_RETURN_MS = 7 * 24 * 60 * 60 * 1000;
export const STEP_UP_TTL_MS = 15 * 60 * 1000;
/** Account deletion needs a Telegram sign-in not older than this (each sign-in creates a new session). */
export const FRESH_LOGIN_MS = 5 * 60 * 1000;
/** True when the sign-in (session creation time) is recent enough for account deletion. */
export function isFreshLogin(createdAt: string, now = Date.now()): boolean {
  return now - Date.parse(createdAt) <= FRESH_LOGIN_MS;
}
export const LOGIN_STATE_TTL_MS = 10 * 60 * 1000;

export const SESSION_COOKIE = "mo_session";
/** Short-lived hint so a blocked person can be shown the reason on the login page. */
export const BLOCKED_COOKIE = "mo_blocked";
/** Binds a login attempt to the browser that started it (login CSRF protection). */
export const LOGIN_STATE_COOKIE = "mo_login_state";

export type SessionRow = {
  expires_at: string;
  revoked_at: string | null;
  is_admin_session: boolean;
  created_at: string;
};

export function newExpiry(isAdmin: boolean, now = Date.now()): Date {
  return new Date(now + (isAdmin ? ADMIN_SESSION_TTL_MS : SESSION_TTL_MS));
}

export function isSessionValid(s: SessionRow, now = Date.now()): boolean {
  return s.revoked_at === null && Date.parse(s.expires_at) > now;
}

/**
 * Staff rights end after 12 hours, but the site still knows the person: the session goes on without
 * the rights, as that of any player. The admin pages ask to sign in again.
 */
export function hasOutlivedStaffRights(s: SessionRow, now = Date.now()) {
  const ended = now - Date.parse(s.expires_at);
  return (
    s.is_admin_session &&
    s.revoked_at === null &&
    ended >= 0 &&
    ended <= STAFF_RETURN_MS
  );
}

/** Rolling extension for normal sessions only; admin sessions keep their fixed expiry. */
export function extendedExpiry(s: SessionRow, now = Date.now()): Date | null {
  return s.is_admin_session ? null : new Date(now + SESSION_TTL_MS);
}

export function cookieOptions(
  expires: Date,
  secure = process.env.NODE_ENV === "production",
) {
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    expires,
  };
}

/** The cookie lives a year; the expiry in the database (30 days rolling) is the source of truth. */
export const sessionCookie = (now = Date.now()) =>
  cookieOptions(new Date(now + 365 * 24 * 60 * 60 * 1000));

/**
 * The same inside a frame of web.telegram.org. There the site is a third party, so an ordinary
 * cookie is not sent; a partitioned one lives only inside Telegram and is of no use to other sites.
 */
export const framedSessionCookie = (now = Date.now()) => ({
  ...sessionCookie(now),
  secure: true,
  sameSite: "none" as const,
  partitioned: true,
});

/** Only same-site relative paths are allowed as post-login targets (no open redirect). */
export function safeReturnTo(value: string | null | undefined): string {
  const fallback = "/dashboard";
  // Browsers strip tabs and newlines inside URLs, so "/<TAB>/evil.test" would become "//evil.test".
  if (!value || /[\u0000-\u001f\u007f\u005c]/.test(value)) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  const probe = "https://placeholder.invalid";
  try {
    const u = new URL(value, probe);
    if (u.origin !== probe) return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}
