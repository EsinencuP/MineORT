import "server-only";
import { db } from "@/lib/supabase-admin";
import { fullDate } from "@/lib/site/dates";
import { weekLine } from "@/lib/site/week";
import { getEvent } from "@/lib/social/events";
import { getFeedPost } from "@/lib/social/store";
import { GUEST, playerViewer } from "@/lib/social/viewer";
import { blockBot, botMessage, botReply, linkedBotChat } from "./bot";
import { botOpener, miniAppEnabled } from "./bot-commands";
import {
  digestText,
  esc,
  noticeText,
  opener,
  when,
  type Notice,
  type Reply,
} from "./bot-text";
import {
  mutedScopes,
  notificationLabels,
  notificationPreferences,
  notificationTarget,
  visibleOnChannel,
  type Notification,
} from "./notifications";
import { nextTelegramWindow } from "./preferences";
import { smsMessage, smsReplyToken } from "./sms";

type Lease = { notification_id: string; lease_id: string; attempts: number };
type Delivery = { lease: Lease; item: Notification };

async function stop(
  lease: Lease,
  state: "delivered" | "stopped" | "retry",
  retry?: Date,
) {
  const now = new Date().toISOString();
  const update =
    state === "delivered"
      ? { delivered_at: now }
      : state === "stopped"
        ? { stopped_at: now }
        : { next_attempt_at: retry!.toISOString() };
  const { error } = await db()
    .from("notification_deliveries")
    .update({ ...update, lease_id: null })
    .eq("notification_id", lease.notification_id)
    .eq("channel", "telegram")
    .eq("lease_id", lease.lease_id);
  if (error)
    throw new Error(`notification delivery acknowledgement: ${error.message}`);
}

async function sendUserBatch(userId: string, deliveries: Delivery[]) {
  const [preferences, muted, chatId, viewer] = await Promise.all([
    notificationPreferences(userId),
    mutedScopes(userId),
    linkedBotChat(userId),
    playerViewer(userId),
  ]);
  const open = botOpener();
  const now = new Date();
  const messages: { lease: Lease; notice: Notice; item: Notification }[] = [];
  for (const { item, lease } of deliveries) {
    if (!chatId || !visibleOnChannel(item, preferences, muted, "telegram")) {
      await stop(lease, "stopped");
      continue;
    }
    const target = await notificationTarget(item, viewer);
    if (!target || muted.has(target.scope)) {
      await stop(lease, "stopped");
      continue;
    }
    const scheduled = nextTelegramWindow(
      preferences,
      new Date(item.due_at),
      now,
    );
    if (scheduled.getTime() > now.getTime()) {
      await stop(lease, "retry", scheduled);
      continue;
    }
    messages.push({
      lease,
      item,
      notice: {
        kind: item.kind,
        label: notificationLabels[item.kind] ?? "Обновление MineOrt",
        ...target,
      },
    });
  }
  if (!chatId) return { sent: 0, wait: 0 };
  const digest = messages.filter((message) => message.item.kind !== "sms");
  const groups =
    preferences.telegram_mode === "digest"
      ? [
          ...Array.from({ length: Math.ceil(digest.length / 8) }, (_, i) =>
            digest.slice(i * 8, i * 8 + 8),
          ),
          ...messages
            .filter((message) => message.item.kind === "sms")
            .map((message) => [message]),
        ]
      : messages.map((message) => [message]);
  let sent = 0;
  let wait = 0;
  for (const group of groups) {
    // Refresh consent and identity before every external send, including an in-flight batch.
    if ((await linkedBotChat(userId)) !== chatId) {
      await Promise.all(group.map(({ lease }) => stop(lease, "stopped")));
      continue;
    }
    const fresh = await notificationPreferences(userId);
    const nowMuted = await mutedScopes(userId);
    const permitted: typeof messages = [];
    for (const message of group) {
      const { data: current, error } = await db()
        .from("community_notifications")
        .select("removed_at")
        .eq("id", message.item.id)
        .maybeSingle();
      if (error) throw new Error(`notification state: ${error.message}`);
      const target = await notificationTarget(message.item, viewer);
      if (
        !current ||
        current.removed_at ||
        !visibleOnChannel(message.item, fresh, nowMuted, "telegram") ||
        !target ||
        nowMuted.has(target.scope)
      ) {
        await stop(message.lease, "stopped");
      } else permitted.push(message);
    }
    if (!permitted.length) continue;
    const first = permitted[0];
    let response;
    if (first.item.kind === "sms") {
      const message = await smsMessage(userId, first.item.target_id, true);
      if (!message) {
        await stop(first.lease, "stopped");
        continue;
      }
      const token = await smsReplyToken(first.item.id, userId);
      response = await botMessage(
        chatId,
        `${message.sender}: ${message.body}`,
        {
          inline_keyboard: [
            [{ text: "Ответить в Minecraft", callback_data: `sms:${token}` }],
          ],
        },
      );
    } else {
      response = await botReply(
        chatId,
        permitted.length > 1
          ? digestText(
              permitted.map((message) => message.notice),
              fresh.timezone,
              open,
            )
          : noticeText(first.notice, fresh.timezone, open),
      );
    }
    if (response.status === 429) wait = Math.max(wait, response.retryAfter, 1);
    if (response.ok) sent += permitted.length;
    if (response.status === 403) await blockBot(chatId);
    await Promise.all(
      permitted.map(({ lease }) => {
        if (response.ok) return stop(lease, "delivered");
        if (response.status === 403 || response.status === 400)
          return stop(lease, "stopped");
        const seconds = Math.max(
          response.retryAfter,
          Math.min(3600, 15 * 2 ** Math.min(lease.attempts, 8)),
        );
        return stop(lease, "retry", new Date(Date.now() + seconds * 1000));
      }),
    );
  }
  return { sent, wait };
}

/** Telegram allows about 30 messages a second to different people; the job has a minute. */
const BATCH = 25;
const BUDGET_MS = 35_000;

async function deliverBatch() {
  const { data: leases, error } = await db().rpc("claim_community_deliveries", {
    p_channel: "telegram",
    p_limit: BATCH,
  });
  if (error) throw new Error(`claim Telegram notifications: ${error.message}`);
  const ids = (leases as Lease[]).map((lease) => lease.notification_id);
  if (!ids.length) return { claimed: 0, sent: 0, wait: 0 };
  const { data, error: readError } = await db()
    .from("community_notifications")
    .select("*")
    .in("id", ids);
  if (readError)
    throw new Error(`telegram notification lookup: ${readError.message}`);
  const byId = new Map((data as Notification[]).map((item) => [item.id, item]));
  const users = new Map<string, Delivery[]>();
  for (const lease of leases as Lease[]) {
    const item = byId.get(lease.notification_id);
    if (!item) continue;
    const list = users.get(item.user_id) ?? [];
    list.push({ item, lease });
    users.set(item.user_id, list);
  }
  const result = await Promise.all(
    [...users.entries()].map(([userId, deliveries]) =>
      sendUserBatch(userId, deliveries),
    ),
  );
  return {
    claimed: ids.length,
    sent: result.reduce((sum, r) => sum + r.sent, 0),
    wait: Math.max(...result.map((r) => r.wait)),
  };
}

export async function deliverTelegramNotifications() {
  if (!process.env.APP_URL || !process.env.TELEGRAM_BOT_TOKEN) return 0;
  const started = Date.now();
  let sent = 0;
  while (Date.now() - started < BUDGET_MS) {
    const batch = await deliverBatch();
    sent += batch.sent;
    // the queue is empty, or Telegram asked to slow down: the next minute goes on
    if (batch.claimed < BATCH || batch.wait) break;
  }
  return sent;
}

type GroupPost = { target_type: "event" | "post" | "week"; target_id: string };

/** What the official group gets: only things that a guest of the site sees as well. */
async function groupReply(post: GroupPost): Promise<Reply | null> {
  // a group cannot have Mini App buttons, a link through the bot opens it there
  const bot = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "");
  const open = opener(process.env.APP_URL!, false);
  if (post.target_type === "event") {
    const e = await getEvent(GUEST, post.target_id, false);
    if (!e || e.cancelled || e.started) return null;
    return {
      text: [
        `<b>Новое событие: ${esc(e.title)}</b>`,
        when(e.startsAt, e.organizerTz),
        e.place && `Где: ${esc(e.place)}`,
        e.description && `\n${esc(e.description.slice(0, 500))}`,
      ]
        .filter(Boolean)
        .join("\n"),
      keys: [
        [
          miniAppEnabled() && bot
            ? {
                text: "Записаться",
                url: `https://t.me/${bot}?startapp=event_${e.id}`,
              }
            : open("Записаться", `/social/calendar/${e.id}`),
        ],
      ],
    };
  }
  if (post.target_type === "post") {
    const news = await getFeedPost(GUEST, post.target_id);
    return (
      news && {
        text: `<b>Новость MineOrt</b>\n\n${esc(news.body)}`,
        keys: [[open("Читать на сайте", `/social/post/${news.id}`)]],
      }
    );
  }
  const { data, error } = await db()
    .from("weekly_summaries")
    .select("numbers, starts_at")
    .eq("id", post.target_id)
    .maybeSingle();
  if (error) throw new Error(`week: ${error.message}`);
  return (
    data && {
      text: `<b>Неделя с ${fullDate(data.starts_at as string)}</b>\n\n${weekLine(data.numbers as Record<string, number>)}`,
      keys: [[open("Хроника мира", "/social/chronicle")]],
    }
  );
}

/** News and public events for the official group, when the site has one. */
export async function deliverGroupPosts() {
  const group = process.env.TELEGRAM_GROUP_ID?.trim();
  if (!group || !process.env.APP_URL || !process.env.TELEGRAM_BOT_TOKEN)
    return 0;
  const { data, error } = await db().rpc("claim_group_posts", { p_limit: 5 });
  if (error) throw new Error(`claim group posts: ${error.message}`);
  let sent = 0;
  for (const post of data as GroupPost[]) {
    const reply = await groupReply(post);
    const result = reply ? await botReply(group, reply) : { ok: true };
    if (!result.ok) continue; // tried again later, five times at most
    const done = await db()
      .from("telegram_group_posts")
      .update({ sent_at: new Date().toISOString() })
      .eq("target_type", post.target_type)
      .eq("target_id", post.target_id);
    if (done.error) throw new Error(`group post: ${done.error.message}`);
    if (reply) sent++;
  }
  return sent;
}
