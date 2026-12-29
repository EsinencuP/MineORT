export const NOTIFICATION_CATEGORIES = {
  news: "Новости сервера",
  game: "Игра и чат",
  events: "События",
  guilds: "Гильдии и проекты",
  social: "Лента и атлас",
  progress: "Прогресс и доступ",
  staff: "Модерация",
} as const;

export type Category = keyof typeof NOTIFICATION_CATEGORIES;
export type Channel = "site" | "telegram" | "minecraft";
export const CHANNELS: Record<Channel, string> = {
  site: "Сайт",
  telegram: "Telegram",
  minecraft: "Игра",
};
export const NOTIFICATION_TYPES = {
  announcement: ["news", "Важные объявления"],
  weekly_summary: ["news", "Итоги недели"],
  event_announced: ["events", "Анонсы новых событий"],
  event_invited: ["events", "Приглашение на событие"],
  event_joined: ["events", "Запись на событие"],
  event_reminder: ["events", "Напоминание"],
  event_rescheduled: ["events", "Перенос"],
  event_cancelled: ["events", "Отмена"],
  event_seat: ["events", "Место из очереди"],
  event_request: ["events", "Заявки на ваше событие"],
  event_declined: ["events", "Ответ организатора"],
  event_results: ["events", "Итоги события"],
  sms: ["game", "Личное сообщение"],
  comment_reply: ["social", "Ответ или упоминание"],
  post_reactions: ["social", "Реакции"],
  build_invited: ["social", "Приглашение в соавторы"],
  raid_contribution: ["guilds", "Подтверждение вклада"],
  project_contribution: ["guilds", "Вклад в ваш проект"],
  project_news: ["guilds", "Новости проекта"],
  achievement: ["progress", "Достижение"],
  application_decided: ["progress", "Решение по заявке"],
  staff_application: ["staff", "Новые заявки на сервер"],
  staff_report: ["staff", "Новые жалобы"],
} as const satisfies Record<string, readonly [Category, string]>;

export type NotificationKind = keyof typeof NOTIFICATION_TYPES;
export type Preferences = {
  channels: Partial<
    Record<Category | NotificationKind, Partial<Record<Channel, boolean>>>
  >;
  reminder_minutes: number[];
  timezone: string;
  quiet_from: string | null;
  quiet_to: string | null;
  telegram_mode: "instant" | "digest";
};

export const DEFAULT_PREFERENCES: Preferences = {
  channels: {},
  reminder_minutes: [1440, 15],
  timezone: "Europe/Chisinau",
  quiet_from: null,
  quiet_to: null,
  telegram_mode: "instant",
};

/**
 * Channels of a kind until the player chooses: what cannot wait goes to Telegram at once (only to
 * those who connected the bot), announcements stay on the site. The database repeats the Telegram
 * part for announcements to everybody, see public.announce().
 */
const URGENT = { telegram: true };
const QUIET = { minecraft: false };
const KIND_DEFAULTS: Partial<
  Record<NotificationKind, Partial<Record<Channel, boolean>>>
> = {
  event_reminder: URGENT,
  event_rescheduled: URGENT,
  event_cancelled: URGENT,
  event_seat: URGENT,
  event_request: URGENT,
  event_declined: URGENT,
  application_decided: URGENT,
  staff_application: URGENT,
  staff_report: URGENT,
  event_announced: QUIET,
};

const isKind = (kind: string | undefined): kind is NotificationKind =>
  !!kind && Object.hasOwn(NOTIFICATION_TYPES, kind);

export function channelEnabled(
  preferences: Preferences,
  category: Category,
  channel: Channel,
  kind?: string,
) {
  return (
    (isKind(kind) ? preferences.channels[kind]?.[channel] : undefined) ??
    preferences.channels[category]?.[channel] ??
    (isKind(kind) ? KIND_DEFAULTS[kind]?.[channel] : undefined) ??
    // personal messages and events also reach a player who is in the game
    (channel === "site" ||
      (channel === "minecraft" &&
        (category === "game" || category === "events")))
  );
}

/** The kinds of a category with the channels as they work now, for the forms. */
export const kindsOf = (preferences: Preferences, category: Category) =>
  (
    Object.entries(NOTIFICATION_TYPES) as [
      NotificationKind,
      readonly [Category, string],
    ][]
  )
    .filter(([, [group]]) => group === category)
    .map(([kind, [, title]]) => ({
      kind,
      title,
      on: Object.fromEntries(
        (Object.keys(CHANNELS) as Channel[]).map((channel) => [
          channel,
          channelEnabled(preferences, category, channel, kind),
        ]),
      ) as Record<Channel, boolean>,
    }));

/** The choice of a player with some kinds switched for one channel. */
export function withChannel(
  preferences: Preferences,
  kinds: readonly NotificationKind[],
  channel: Channel,
  on: boolean,
): Preferences {
  const channels = { ...preferences.channels };
  for (const kind of kinds)
    channels[kind] = { ...channels[kind], [channel]: on };
  return { ...preferences, channels };
}

/** Things a player can silence one by one; a whole kind is switched off in the settings. */
export const canMute = (scope: string) =>
  /^(event|post|project|build|guild|marker|dialog):/.test(scope);

const clockMinutes = (value: string) =>
  Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));

export function nextTelegramWindow(
  preferences: Preferences,
  due: Date,
  now: Date,
) {
  const { quiet_from: from, quiet_to: to, telegram_mode: mode } = preferences;
  if ((!from || !to || from === to) && mode === "instant") return now;
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: preferences.timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const date = new Intl.DateTimeFormat("sv-SE", {
    timeZone: preferences.timezone,
    dateStyle: "short",
  });
  const start = from ? clockMinutes(from) : 0;
  const end = to ? clockMinutes(to) : 0;
  const quiet = (minute: number) =>
    start <= end
      ? minute >= start && minute < end
      : minute >= start || minute < end;
  const dueDay = date.format(due);
  const dueMinute = clockMinutes(formatter.format(due));
  const digestMinute = 18 * 60;
  let digestDay = dueDay;
  if (dueMinute >= digestMinute) {
    const nextDay = new Date(`${dueDay}T00:00:00Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    digestDay = nextDay.toISOString().slice(0, 10);
  }
  for (let i = 0; i <= 3000; i++) {
    const candidate = new Date(now.getTime() + i * 60_000);
    const currentMinute = clockMinutes(formatter.format(candidate));
    if (quiet(currentMinute)) continue;
    if (mode === "instant") return candidate;
    const candidateDay = date.format(candidate);
    if (
      candidateDay > digestDay ||
      (candidateDay === digestDay && currentMinute >= digestMinute)
    )
      return candidate;
  }
  return new Date(now.getTime() + 3_600_000);
}
