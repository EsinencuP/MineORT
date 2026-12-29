import "server-only";
import {
  createSession,
  findUserByTelegramId,
  getUserAccess,
  isTombstoneBlocked,
  logSecurityEvent,
  upsertTelegramUser,
} from "./store";

export type SignIn =
  | { ok: true; token: string; userId: string }
  | {
      ok: false;
      /** Why and until when; null for an identity that may not come back at all. */
      blocked: { reason: string | null; until: string | null } | null;
    };

/**
 * Signs in the person Telegram has vouched for, creating the account at the first visit. The
 * callback of the site login and the Mini App share it, so both refuse the same people.
 */
export async function signIn(
  profile: { telegramId: string; username: string | null; name: string | null },
  from: { ip: string | null; userAgent: string | null },
): Promise<SignIn> {
  // A deleted-and-banned identity must not come back as a new account. An existing account is
  // judged by its own status below, which also gives the person the reason for the block.
  if (
    !(await findUserByTelegramId(profile.telegramId)) &&
    (await isTombstoneBlocked(profile.telegramId))
  ) {
    await logSecurityEvent({ type: "login_blocked_tombstone", ip: from.ip });
    return { ok: false, blocked: null };
  }
  const { userId } = await upsertTelegramUser(profile);
  const access = await getUserAccess(userId);
  if (access.account_status !== "active") {
    await logSecurityEvent({
      type: "login_blocked_account",
      ip: from.ip,
      userId,
    });
    return {
      ok: false,
      blocked: {
        reason: access.restriction_reason,
        until: access.banned_until,
      },
    };
  }
  const { token } = await createSession({
    userId,
    isAdmin: access.site_role !== "player", // staff get a 12 h session with step-up
    ...from,
  });
  return { ok: true, token, userId };
}
