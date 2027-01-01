"use server";

import { redirect } from "next/navigation";
import {
  AccessError,
  acceptRules,
  currentRules,
  hasAcceptedCurrentRules,
  joinOpen,
  redeemInvitation,
  reserveNickname,
  submitApplication,
  withdrawApplication,
} from "@/lib/access/store";
import { messageFor } from "@/lib/access/messages";
import { getCurrentUser } from "@/lib/auth/current-user";
import { confirmGameLogin, unlinkGame } from "@/lib/bridge/login";
import { safeReturnTo } from "@/lib/auth/session-policy";
import { isEnabled } from "@/lib/flags";
import { answerAt } from "./run";

const str = (v: FormDataEntryValue | null) =>
  typeof v === "string" ? v.trim() : "";

/**
 * The rules checkbox in the access forms: if the current rules are not accepted yet, the box must be
 * ticked, and ticking it records the acceptance in the same step.
 */
async function ensureRulesAccepted(userId: string, formData: FormData) {
  if (await hasAcceptedCurrentRules(userId)) return;
  const current = await currentRules();
  if (!current) throw new AccessError("rules_missing");
  if (formData.get("rules") !== "on") throw new AccessError("rules_required");
  await acceptRules(userId, current.id);
}

async function attempt(
  formData: FormData,
  fallbackPath: string,
  fn: (userId: string) => Promise<unknown>,
) {
  const back = safeReturnTo(str(formData.get("return_to")) || fallbackPath);
  const user = await getCurrentUser();
  if (!user)
    redirect(`/api/auth/telegram/start?return_to=${encodeURIComponent(back)}`);
  try {
    await fn(user.userId);
    return { back };
  } catch (e) {
    if (!(e instanceof AccessError)) throw e;
    return { back, error: e.code as string };
  }
}

/** Runs a mutation as the signed-in user; always ends in a redirect with ?error=code or ?ok=1. */
async function run(
  formData: FormData,
  fallbackPath: string,
  okKey: string,
  fn: (userId: string) => Promise<unknown>,
): Promise<never> {
  const { back, error } = await attempt(formData, fallbackPath, fn);
  answerAt(back, error ? { error } : { ok: okKey });
}

/** The same for a `KeepForm`: a refusal comes back as words, and what was typed is not lost. */
async function runForm(...args: Parameters<typeof run>): Promise<string> {
  const [formData, fallbackPath, okKey, fn] = args;
  const { back, error } = await attempt(formData, fallbackPath, fn);
  if (error) return messageFor(error)!;
  answerAt(back, { ok: okKey });
}

export async function acceptRulesAction(formData: FormData) {
  return run(formData, "/rules", "rules", (uid) =>
    acceptRules(uid, str(formData.get("version_id"))),
  );
}

export async function reserveNickAction(formData: FormData) {
  return runForm(formData, "/onboarding/minecraft", "nick", (uid) =>
    reserveNickname(uid, str(formData.get("nick"))),
  );
}

/**
 * Open access: the nickname (when it is not chosen yet), the rules, and the player is in.
 * While no rules are published there is nothing to accept.
 */
export async function joinAction(formData: FormData) {
  return runForm(formData, "/onboarding/minecraft", "joined", async (uid) => {
    if (isEnabled("ff_invitations")) throw new AccessError("forbidden");
    if (await currentRules()) await ensureRulesAccepted(uid, formData);
    const nick = str(formData.get("nick"));
    if (nick) await reserveNickname(uid, nick);
    await joinOpen(uid);
  });
}

export async function redeemInvitationAction(formData: FormData) {
  return runForm(formData, "/onboarding/minecraft", "invite", async (uid) => {
    if (!isEnabled("ff_invitations"))
      throw new AccessError("invitation_invalid");
    await ensureRulesAccepted(uid, formData);
    await redeemInvitation(uid, str(formData.get("token")));
  });
}

export async function submitApplicationAction(formData: FormData) {
  // The short form: why, and (optionally) who invited. An older single "text" field still works.
  const why = str(formData.get("why"));
  const from = str(formData.get("referrer"));
  const text =
    [
      why && `Почему хочу присоединиться: ${why}`,
      from && `Откуда узнал: ${from}`,
    ]
      .filter(Boolean)
      .join("\n") || str(formData.get("text"));
  return runForm(formData, "/onboarding/minecraft", "applied", async (uid) => {
    await ensureRulesAccepted(uid, formData);
    await submitApplication(uid, text.slice(0, 1000) || null);
  });
}

/** The one-time code the game shows at the first login. */
export async function confirmGameLoginAction(formData: FormData) {
  return run(formData, "/dashboard", "game_confirmed", (uid) =>
    confirmGameLogin(uid, str(formData.get("code"))),
  );
}

export async function unlinkGameAction(formData: FormData) {
  return run(formData, "/dashboard", "game_unlinked", unlinkGame);
}

export async function withdrawApplicationAction(formData: FormData) {
  return run(formData, "/onboarding/minecraft", "withdrawn", (uid) =>
    withdrawApplication(uid),
  );
}
