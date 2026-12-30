import "server-only";
import { db } from "@/lib/supabase-admin";
import {
  getEvent,
  eventPath,
  seatHoldSeconds,
  type EventView,
} from "@/lib/social/events";
import { isStaff } from "@/lib/auth/store";
import { weekLine } from "@/lib/site/week";
import type { Viewer } from "@/lib/social/viewer";
import { isEnabled } from "@/lib/flags";
import {
  channelEnabled,
  DEFAULT_PREFERENCES,
  type Category,
  type Channel,
  type Preferences,
} from "./preferences";
import { ACHIEVEMENTS, FEATS, isAchievement, isFeat } from "./achievements";
import {
  commentPath,
  discussionsEnabled,
  getComment,
  type ThreadType,
} from "./discussions";
import { getProject } from "@/lib/projects/store";
import { buildsEnabled, getBuild } from "@/lib/social/builds";
import { authorsOf } from "@/lib/social/authors";
import { getFeedPost } from "@/lib/social/store";
import { smsEnabled, smsMessage } from "./sms";

export const notificationLabels: Record<string, string> = {
  event_invited: "Вас пригласили на событие",
  event_joined: "Вы записались на событие",
  event_reminder: "Напоминание о событии",
  event_rescheduled: "Событие перенесено",
  event_cancelled: "Событие отменено",
  event_seat: "Для вас освободилось место",
  event_results: "Подведены итоги события",
  event_announced: "Новое событие",
  event_request: "Заявка на ваше событие",
  event_declined: "Организатор не подтвердил запись",
  announcement: "Важное объявление",
  weekly_summary: "Итоги недели",
  application_decided: "Решение по заявке",
  staff_application: "Новая заявка на сервер",
  staff_report: "Новая жалоба",
  comment_reply: "Новый ответ или упоминание",
  post_reactions: "Реакции на вашу публикацию",
  build_invited: "Вас назвали соавтором постройки",
  sms: "Личное сообщение",
  achievement: "Получено достижение",
  raid_contribution: "Вклад в стройку подтверждён",
  project_contribution: "Участник отметил вклад в ваш проект",
  project_news: "Новость проекта",
};

export type Notification = {
  id: string;
  user_id: string;
  kind: string;
  category: Category;
  target_type: string;
  target_id: string;
  /** An achievement is named here: "achievement:<code>". */
  dedupe_key?: string;
  due_at: string;
  read_at: string | null;
  removed_at: string | null;
};

/** Which achievement a message is about. */
export function achievementOf({ kind, dedupe_key }: Notification) {
  const code = kind === "achievement" && dedupe_key?.split(":")[1];
  return isAchievement(code) ? code : null;
}

export const notificationsEnabled = () =>
  isEnabled("ff_community_notifications");

export async function notificationPreferences(
  userId: string,
): Promise<Preferences> {
  const { data, error } = await db()
    .from("notification_preferences")
    .select(
      "channels, reminder_minutes, timezone, quiet_from, quiet_to, telegram_mode",
    )
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`notification preferences: ${error.message}`);
  return (data as Preferences | null) ?? DEFAULT_PREFERENCES;
}

export async function saveNotificationPreferences(
  userId: string,
  preferences: Preferences,
) {
  const { error } = await db().rpc("save_community_preferences", {
    p_user: userId,
    p_channels: preferences.channels,
    p_reminders: preferences.reminder_minutes,
    p_timezone: preferences.timezone,
    p_quiet_from: preferences.quiet_from,
    p_quiet_to: preferences.quiet_to,
    p_mode: preferences.telegram_mode,
  });
  if (error)
    throw new Error(`notification preferences update: ${error.message}`);
}

/** Marks one notification, or all of them, as read. */
export async function markRead(userId: string, id: string | "all") {
  const now = new Date().toISOString();
  const query = db()
    .from("community_notifications")
    .update({ read_at: now })
    .eq("user_id", userId)
    .is("read_at", null)
    .lte("due_at", now);
  const { error } = await (id === "all" ? query : query.eq("id", id));
  if (error) throw new Error(`read notifications: ${error.message}`);
}

export async function mutedScopes(userId: string) {
  const { data, error } = await db()
    .from("notification_mutes")
    .select("scope")
    .eq("user_id", userId);
  if (error) throw new Error(`notification mutes: ${error.message}`);
  return new Set<string>(data.map((row) => row.scope));
}

export function visibleOnChannel(
  notification: Notification,
  preferences: Preferences,
  muted: Set<string>,
  channel: Channel,
) {
  return (
    !notification.removed_at &&
    channelEnabled(
      preferences,
      notification.category,
      channel,
      notification.kind,
    ) &&
    !muted.has(`category:${notification.category}`) &&
    !muted.has(`${notification.target_type}:${notification.target_id}`)
  );
}

const short = (text: string, most = 120) =>
  text.length > most ? `${text.slice(0, most)}…` : text;

export type NotificationTarget = {
  title: string;
  /** The event itself, for messages that show its time and buttons. */
  event?: EventView;
  href: string;
  deadline: string | null;
  scope: string;
  reply?: { type: ThreadType; targetId: string; commentId: string };
};

/** Whose application it is: the nickname, or the name in Telegram. */
async function applicantOf(id: string) {
  const { data, error } = await db()
    .from("applications")
    .select("user_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`applicant: ${error.message}`);
  const user = data?.user_id as string | undefined;
  const name = user && (await authorsOf([user])).get(user)?.name;
  return name ? `Заявка: ${name}` : "Открыть заявки";
}

export async function notificationTarget(
  notification: Notification,
  viewer: Viewer,
): Promise<NotificationTarget | null> {
  if (!viewer.userId) return null;
  if (notification.target_type === "sms" && smsEnabled() && viewer.userId) {
    const sms = await smsMessage(viewer.userId, notification.target_id, true);
    if (!sms) return null;
    return {
      title: `От ${sms.sender}`,
      // the conversation itself; a name that is not a nickname has only the list
      href: /^\w{3,16}$/.test(sms.sender)
        ? `/dashboard/messages?with=${sms.sender}#sms-${sms.id}`
        : "/dashboard/messages",
      deadline: null,
      scope: `dialog:${sms.sender_id}`,
    };
  }
  if (notification.target_type === "comment" && discussionsEnabled()) {
    const comment = await getComment(viewer, notification.target_id);
    if (!comment) return null;
    const author = (await authorsOf([comment.author_id])).get(
      comment.author_id,
    );
    return {
      title: `${author?.name ?? "Игрок"}: ${short(comment.body)}`,
      href: commentPath(comment),
      deadline: null,
      scope: `${comment.target_type}:${comment.target_id}`,
      reply: {
        type: comment.target_type,
        targetId: comment.target_id,
        commentId: comment.id,
      },
    };
  }
  if (notification.target_type === "post" && discussionsEnabled()) {
    const post = await getFeedPost(viewer, notification.target_id);
    if (!post) return null;
    return {
      title:
        notification.kind === "announcement"
          ? short(post.body, 300)
          : notification.kind === "comment_reply"
            ? `${post.author.name}: ${short(post.body)}`
            : short(post.body) || "Открыть публикацию",
      href: `/social/post/${post.id}`,
      deadline: null,
      scope: `post:${post.id}`,
    };
  }
  if (notification.target_type === "build" && buildsEnabled()) {
    const build = await getBuild(viewer, notification.target_id);
    if (!build || (notification.kind === "build_invited" && !build.invited))
      return null;
    return {
      title: build.title,
      href: `/social/builds/${build.id}`,
      deadline: null,
      scope: `build:${build.id}`,
    };
  }
  if (notification.target_type === "project" && isEnabled("ff_p1a")) {
    const project = await getProject(viewer, notification.target_id);
    if (!project) return null;
    return {
      title: project.title,
      href: `/social/projects/${project.id}`,
      deadline: null,
      scope: `project:${project.id}`,
    };
  }
  if (notification.category === "staff") {
    if (!(await isStaff(viewer.userId))) return null;
    const application = notification.target_type === "application";
    return {
      title: application
        ? await applicantOf(notification.target_id)
        : "Открыть жалобы",
      href: application ? "/admin/applications" : "/admin/moderation",
      deadline: null,
      scope: "category:staff",
    };
  }
  if (notification.target_type === "application") {
    const { data, error } = await db()
      .from("applications")
      .select("status")
      .eq("id", notification.target_id)
      .eq("user_id", viewer.userId)
      .maybeSingle();
    if (error) throw new Error(`application: ${error.message}`);
    if (data?.status !== "approved" && data?.status !== "rejected") return null;
    return {
      title:
        data.status === "approved"
          ? "Вас приняли. Что делать дальше, написано на главной"
          : "Заявка отклонена. Причина написана на главной",
      href: "/",
      deadline: null,
      scope: `application:${notification.target_id}`,
    };
  }
  if (notification.target_type === "week" && isEnabled("ff_p1a")) {
    const { data, error } = await db()
      .from("weekly_summaries")
      .select("numbers")
      .eq("id", notification.target_id)
      .maybeSingle();
    if (error) throw new Error(`week: ${error.message}`);
    if (!data) return null;
    return {
      title: weekLine(data.numbers as Record<string, number>),
      href: "/social/chronicle",
      deadline: null,
      scope: "category:news",
    };
  }
  if (
    notification.target_type === "progress" &&
    isEnabled("ff_community_progress") &&
    notification.target_id === viewer.userId
  ) {
    const code = achievementOf(notification);
    return {
      title: !code
        ? "Ваши достижения"
        : isFeat(code)
          ? `${FEATS[code].title}. Награда: ${FEATS[code].item.toLowerCase()}, тег и цвет ника`
          : ACHIEVEMENTS[code].title,
      href: "/dashboard/progress",
      deadline: null,
      scope: `progress:${viewer.userId}`,
    };
  }
  if (notification.target_type !== "event" || !isEnabled("ff_p1b_social"))
    return null;
  const event = await getEvent(viewer, notification.target_id, false);
  if (!event) return null;
  if (notification.kind === "event_seat" && !event.offeredUntil) return null;
  if (
    (notification.kind === "event_announced" &&
      (event.cancelled || event.started)) ||
    (notification.kind === "event_request" && !event.requests)
  )
    return null;
  if (
    notification.kind === "event_reminder" &&
    (event.cancelled ||
      !event.joined ||
      Date.parse(event.startsAt) <= Date.now())
  )
    return null;
  return {
    event,
    title: event.title,
    href: eventPath(event.id),
    deadline: notification.kind === "event_seat" ? event.offeredUntil : null,
    scope: `event:${event.id}`,
  };
}

/** Unread notifications the player wants to see on the site; more than a hundred is just "many". */
export async function unreadCount(userId: string) {
  const [preferences, muted, { data, error }] = await Promise.all([
    notificationPreferences(userId),
    mutedScopes(userId),
    db()
      .from("community_notifications")
      .select("*")
      .eq("user_id", userId)
      .is("read_at", null)
      .is("removed_at", null)
      .lte("due_at", new Date().toISOString())
      .limit(100),
  ]);
  if (error) throw new Error(`unread notifications: ${error.message}`);
  return (data as Notification[]).filter((item) =>
    visibleOnChannel(item, preferences, muted, "site"),
  ).length;
}

export async function inbox(
  viewer: Viewer,
  preferences: Preferences,
  muted: Set<string>,
) {
  const { data, error } = await db()
    .from("community_notifications")
    .select("*")
    .eq("user_id", viewer.userId)
    .is("removed_at", null)
    .lte("due_at", new Date().toISOString())
    .order("due_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`notification inbox: ${error.message}`);
  const relevant = (data as Notification[]).filter((item) =>
    visibleOnChannel(item, preferences, muted, "site"),
  );
  const items = await Promise.all(
    relevant.slice(0, 50).map(async (item) => ({
      ...item,
      target: await notificationTarget(item, viewer),
    })),
  );
  return items.filter((item) => item.target && !muted.has(item.target.scope));
}

export async function maintainWaitlists() {
  if (!isEnabled("ff_community_events") || !isEnabled("ff_p1b_social")) return;
  const { error } = await db().rpc("event_maintain_waitlists", {
    p_hold_seconds: seatHoldSeconds(),
  });
  if (error) throw new Error(`event waitlists: ${error.message}`);
}

export type DeliveryRow = {
  channel: "telegram" | "minecraft";
  kind: string;
  delivered: number;
  stopped: number;
  waiting: number;
  late: number;
  last_delivered: string | null;
};

/** What became of the messages, by channel and kind. */
export async function deliveryReport() {
  const { data, error } = await db().rpc("delivery_report");
  if (error) throw new Error(`delivery report: ${error.message}`);
  return data as DeliveryRow[];
}

/** On Monday morning the past week is counted and told once; the database decides when. */
export async function closeWeek() {
  if (!isEnabled("ff_p1a")) return;
  const { error } = await db().rpc("close_week");
  if (error) throw new Error(`week: ${error.message}`);
}
