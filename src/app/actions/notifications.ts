"use server";

import { notFound, redirect } from "next/navigation";
import { safeReturnTo } from "@/lib/auth/session-policy";
import { isStaff } from "@/lib/auth/store";
import { beginBotLink, connectBot, unlinkBot } from "@/lib/community/bot";
import {
  markRead,
  notificationPreferences,
  notificationsEnabled,
  saveNotificationPreferences,
} from "@/lib/community/notifications";
import {
  canMute,
  CHANNELS,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_TYPES,
  type Channel,
  type NotificationKind,
  type Preferences,
} from "@/lib/community/preferences";
import {
  calendarSubscriptionConfigured,
  changeCalendarSubscription,
} from "@/lib/social/calendar-token";
import { requireFlag } from "@/lib/flags";
import { calendarEnabled, EVENT_ID } from "@/lib/social/events";
import { getViewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";

const BACK = "/dashboard/notifications";
const SETTINGS = `${BACK}/settings`;

/** The page the form was on, with the outcome. */
function done(form: FormData, fallback: string, outcome = ""): never {
  const to = safeReturnTo(String(form.get("return_to") || fallback));
  redirect(outcome ? `${to}${to.includes("?") ? "&" : "?"}${outcome}` : to);
}

async function notificationsUser() {
  if (!notificationsEnabled()) notFound();
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login");
  return viewer.userId;
}

export async function updateCalendarSubscriptionAction(form: FormData) {
  if (!calendarEnabled() || !calendarSubscriptionConfigured()) notFound();
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login");
  await changeCalendarSubscription(
    viewer.userId,
    form.get("operation") === "revoke",
  );
  redirect("/dashboard/calendar");
}

export async function updateNotificationPreferencesAction(form: FormData) {
  const userId = await notificationsUser();
  const timezone = String(form.get("timezone") || "");
  try {
    new Intl.DateTimeFormat("ru", { timeZone: timezone });
  } catch {
    done(form, SETTINGS, "error=notification_invalid");
  }
  const from = String(form.get("quiet_from") || "");
  const to = String(form.get("quiet_to") || "");
  const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if ((from || to) && (!time.test(from) || !time.test(to)))
    done(form, SETTINGS, "error=notification_invalid");
  // the table holds every kind, so a choice for a whole category is not needed any more
  const channels: Preferences["channels"] = {};
  const staff = await isStaff(userId);
  const old = staff ? null : await notificationPreferences(userId);
  for (const [kind, [category]] of Object.entries(NOTIFICATION_TYPES)) {
    const key = kind as NotificationKind;
    if (category === "staff" && old) {
      // not in the form of a player; kept for the day they are staff again
      if (old.channels[key]) channels[key] = old.channels[key];
      continue;
    }
    channels[key] = Object.fromEntries(
      (Object.keys(CHANNELS) as Channel[]).map((channel) => [
        channel,
        form.has(`${kind}:${channel}`),
      ]),
    );
  }
  await saveNotificationPreferences(userId, {
    channels,
    timezone,
    quiet_from: from || null,
    quiet_to: to || null,
    reminder_minutes: [1440, 60, 15, 5].filter((offset) =>
      form.getAll("reminder").includes(String(offset)),
    ),
    telegram_mode:
      form.get("telegram_mode") === "digest" ? "digest" : "instant",
  });
  done(form, SETTINGS, "ok=saved");
}

export async function readNotificationsAction(form: FormData) {
  const userId = await notificationsUser();
  const id = String(form.get("id"));
  if (id !== "all" && !EVENT_ID.test(id)) return;
  await markRead(userId, id);
  done(form, BACK);
}

export async function toggleNotificationMuteAction(form: FormData) {
  const userId = await notificationsUser();
  const scope = String(form.get("scope") || "");
  const [type, target, more] = scope.split(":");
  if (
    more ||
    !(type === "category"
      ? Object.hasOwn(NOTIFICATION_CATEGORIES, target)
      : canMute(scope) && EVENT_ID.test(target))
  )
    return;
  const table = db().from("notification_mutes");
  const { error } =
    form.get("unmute") === "1"
      ? await table.delete().eq("user_id", userId).eq("scope", scope)
      : await table.upsert({ user_id: userId, scope });
  if (error) throw new Error(`notification mute: ${error.message}`);
  done(form, BACK);
}

/** From the Mini App, after Telegram asked the person whether the bot may write. */
export async function allowBotAction() {
  await requireFlag("ff_telegram_miniapp");
  const userId = await notificationsUser();
  const { data, error } = await db()
    .from("telegram_identities")
    .select("telegram_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`telegram identity: ${error.message}`);
  if (data) await connectBot(userId, Number(data.telegram_id));
  redirect("/tg?ok=bot");
}

export async function linkTelegramBotAction() {
  const url = await beginBotLink(await notificationsUser());
  redirect(url ?? `${SETTINGS}?error=notification_bot_unavailable`);
}

export async function unlinkTelegramBotAction() {
  await unlinkBot(await notificationsUser());
  redirect(`${SETTINGS}?ok=unlinked`);
}
