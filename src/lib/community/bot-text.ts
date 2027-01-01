import { BOT_COMMANDS } from "./bot-menu";
import type { ServerStatus } from "@/lib/site/server-status";
import { plural } from "@/lib/site/plural";
import { eventState } from "@/lib/social/event-rules";
import type { EventView } from "@/lib/social/events";
import { ACHIEVEMENTS } from "./achievements";
import type { ChatMessage } from "./chat-rules";
import {
  channelEnabled,
  NOTIFICATION_TYPES,
  type NotificationKind,
  type Preferences,
} from "./preferences";

/** What the bot writes and which buttons it puts under it. No database here: easy to test. */
export type Button = { text: string } & (
  { callback_data: string } | { url: string } | { web_app: { url: string } }
);
export type Reply = { text: string; keys?: Button[][] };

export const esc = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const cut = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1)}…` : text;
const press = (text: string, data: string): Button => ({
  text,
  callback_data: data,
});

export type Open = (text: string, path: string) => Button;
/**
 * A button that opens a page of the site: inside Telegram when the Mini App is on, otherwise in the
 * browser. Telegram accepts a Mini App only over https and only in a private chat.
 */
export const opener =
  (origin: string, miniApp: boolean): Open =>
  (text, path) =>
    miniApp && origin.startsWith("https://")
      ? {
          text,
          web_app: {
            url: `${origin}/tg?to=${encodeURIComponent(path)}`,
          },
        }
      : { text, url: new URL(path, origin).href };

export const when = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));

export const helpText = (open: Open): Reply => ({
  text: [
    "<b>Что умеет бот</b>",
    ...BOT_COMMANDS.map((c) => `/${c.command} · ${c.description}`),
    "",
    "Если игра показала шесть цифр для входа, просто отправьте их сюда.",
  ].join("\n"),
  keys: [[open("Открыть MineOrt", "/tg")]],
});

const CHAT_MARK = { game: "", site: " (сайт)", telegram: " (Telegram)" };
/** The last words of the common chat and how to answer them. */
export const chatText = (messages: ChatMessage[], open: Open): Reply => ({
  text: [
    "<b>Общий чат</b>",
    "",
    ...(messages.length
      ? messages.map(
          (m) =>
            `${m.look?.title ? `[${ACHIEVEMENTS[m.look.title].wear}] ` : ""}<b>${esc(m.name)}</b>${CHAT_MARK[m.source]}: ${esc(m.text)}`,
        )
      : ["Пока тихо."]),
    "",
    "Пишите прямо сюда: ваши сообщения увидят в игре и на сайте. Закончить: /stop",
  ].join("\n"),
  keys: [[press("Обновить", "chat:show"), open("Открыть чат", "/social/chat")]],
});

export const strangerText = (open: Open): Reply => ({
  text: "<b>Привет! Это бот MineOrt.</b>\n\nЭтот Telegram пока не связан с сайтом. Войдите на сайт через Telegram, и бот вас узнает.",
  keys: [[open("Войти в MineOrt", "/dashboard")]],
});

export const offerText = (name: string): Reply => ({
  text: `<b>Подключить аккаунт ${esc(name)}?</b>\n\nПосле этого бот сможет присылать напоминания и новости. Что именно, выберете сами.`,
  keys: [
    [press("Подключить", "bot:link")],
    [press("Это не я", "bot:stranger")],
  ],
});

export const linkedText = (name: string): Reply => ({
  text: `✅ Готово, вы ${esc(name)}.\n\nБот пришлёт напоминания о ваших событиях, переносы и решения по заявкам. Остальное можно включить.`,
  keys: [[press("Настроить уведомления", "set:open")]],
});

export const welcomeText = (name: string, open: Open): Reply => ({
  text: `<b>${esc(name)}, с возвращением!</b>\n\nКоманды: /help`,
  keys: [
    [press("События", "ev:list"), press("Сервер", "srv")],
    [open("Открыть MineOrt", "/tg")],
  ],
});

export function serverText(
  info: {
    status: ServerStatus;
    players: number | null;
    maxPlayers: number | null;
    version: string | null;
    /** Only for those who are let in. */
    address: string | null;
  },
  open: Open,
): Reply {
  const title = {
    online: "🟢 Сервер работает",
    offline: "🔴 Сервер сейчас не отвечает",
    paused: "🟡 Идут технические работы",
    unknown: "Сервер ещё не подключён к сайту",
  }[info.status];
  const lines = [`<b>${title}</b>`];
  if (info.status === "online" && info.players !== null)
    lines.push(
      `В игре: ${info.players}${info.maxPlayers ? ` из ${info.maxPlayers}` : ""}`,
    );
  if (info.version) lines.push(`Версия: ${esc(info.version)}`);
  if (info.address) lines.push(`Адрес: <code>${esc(info.address)}</code>`);
  return {
    text: lines.join("\n"),
    keys: [[press("Обновить", "srv"), open("Как подключиться", "/guide")]],
  };
}

export function profileText(
  p: {
    name: string;
    title: string | null;
    playTime: string | null;
    builds: number;
    achievements: number;
    event: { title: string; startsAt: string } | null;
  },
  timeZone: string,
  open: Open,
  nick: string | null,
): Reply {
  return {
    text: [
      `<b>${esc(p.name)}</b>${p.title ? ` · ${esc(p.title)}` : ""}`,
      "",
      `В игре: ${p.playTime ?? "пока нет данных"}`,
      `Построек: ${p.builds}`,
      `Достижений: ${p.achievements}`,
      p.event
        ? `Ближайшее событие: ${esc(p.event.title)}, ${when(p.event.startsAt, timeZone)}`
        : "Ближайших событий нет",
    ].join("\n"),
    keys: [
      [
        open("Открыть профиль", nick ? `/players/${nick}` : "/dashboard"),
        open("Кто что видит", "/dashboard/privacy"),
      ],
    ],
  };
}

export const statsText = (
  stats: { label: string; text: string }[],
  open: Open,
): Reply => ({
  text: stats.length
    ? [
        "<b>Ваша статистика</b>",
        "",
        ...stats.map((s) => `${esc(s.label)}: ${esc(s.text)}`),
      ].join("\n")
    : "Статистики пока нет: она появится после игры на сервере.",
  keys: [[open("Достижения", "/dashboard/progress")]],
});

const free = (e: EventView) =>
  e.joined
    ? "вы записаны ✅"
    : e.requested
      ? "заявка отправлена"
      : e.seatsLimit !== null
        ? e.attendees + e.reserved >= e.seatsLimit
          ? "мест нет"
          : `есть ${plural(e.seatsLimit - e.attendees - e.reserved, "место", "места", "мест")}`
        : plural(e.attendees, "участник", "участника", "участников");

export function eventsText(
  events: EventView[],
  timeZone: string,
  open: Open,
): Reply {
  if (!events.length)
    return {
      text: "Ближайших событий нет. Создать своё можно на сайте.",
      keys: [[open("Календарь", "/social/calendar")]],
    };
  const button = (e: EventView, n: number) =>
    !e.joined && !e.requested && !e.cancelled && !e.started
      ? press(`${n + 1}. Записаться`, `ev:join:${e.id}`)
      : press(`${n + 1}. Подробнее`, `ev:show:${e.id}`);
  const keys: Button[][] = [];
  events.forEach((e, n) => {
    if (n % 2 === 0) keys.push([]);
    keys.at(-1)!.push(button(e, n));
  });
  return {
    text: [
      "<b>Ближайшие события</b>",
      ...events.map(
        (e, n) =>
          `${n + 1}. ${esc(e.title)}\n${e.started ? "идёт сейчас" : when(e.startsAt, timeZone)} · ${e.cancelled ? "отменено" : free(e)}`,
      ),
    ].join("\n\n"),
    keys: [...keys, [open("Все события", "/social/calendar")]],
  };
}

/** Buttons for one event: only what this player can do now. */
export function eventKeys(e: EventView, open: Open): Button[][] {
  const keys: Button[][] = [];
  const full =
    e.seatsLimit !== null && e.attendees + e.reserved >= e.seatsLimit;
  if (!e.cancelled && !e.started) {
    if (e.joined) keys.push([press("Отменить запись", `ev:leave:${e.id}`)]);
    else if (e.requested)
      keys.push([press("Отозвать заявку", `ev:leave:${e.id}`)]);
    else if (e.offeredUntil)
      keys.push([
        press("Занять место", `ev:confirm:${e.id}`),
        press("Отказаться", `ev:unwait:${e.id}`),
      ]);
    else if (e.waiting)
      keys.push([press("Выйти из очереди", `ev:unwait:${e.id}`)]);
    else if (full && !e.approval)
      keys.push([press("Встать в очередь", `ev:wait:${e.id}`)]);
    else
      keys.push([
        press(e.approval ? "Подать заявку" : "Записаться", `ev:join:${e.id}`),
      ]);
  }
  keys.push([open("Открыть событие", `/social/calendar/${e.id}`)]);
  return keys;
}

export const eventText = (
  e: EventView,
  timeZone: string,
  open: Open,
): Reply => ({
  text: [
    `<b>${esc(e.title)}</b>`,
    `${when(e.startsAt, timeZone)} · ${eventState(e).text.toLowerCase()}`,
    e.place && `Где: ${esc(e.place)}`,
    e.cancelled ? null : `Запись: ${free(e)}`,
    e.description && `\n${esc(cut(e.description, 600))}`,
  ]
    .filter(Boolean)
    .join("\n"),
  keys: [...eventKeys(e, open), [press("← К списку", "ev:list")]],
});

export const projectsText = (
  projects: { id: string; title: string; progress: number }[],
  open: Open,
): Reply => ({
  text: projects.length
    ? [
        "<b>Общие проекты</b>",
        ...projects.map((p) => `${esc(p.title)} · готово ${p.progress}%`),
      ].join("\n")
    : "Открытых проектов сейчас нет.",
  keys: [
    ...projects
      .slice(0, 5)
      .map((p) => [open(cut(p.title, 40), `/social/projects/${p.id}`)]),
    [open("Все проекты", "/social/projects")],
  ],
});

/* ---------------- settings ---------------- */
const GROUPS: { key: string; title: string; kinds: NotificationKind[] }[] = [
  {
    key: "remind",
    title: "Напоминания о моих событиях",
    kinds: ["event_reminder"],
  },
  {
    key: "moves",
    title: "Переносы, отмены, места",
    kinds: ["event_rescheduled", "event_cancelled", "event_seat"],
  },
  {
    key: "requests",
    title: "Приглашения и заявки",
    kinds: [
      "event_invited",
      "event_request",
      "event_declined",
      "build_invited",
      "application_decided",
    ],
  },
  { key: "new", title: "Анонсы новых событий", kinds: ["event_announced"] },
  {
    key: "replies",
    title: "Ответы на мои публикации",
    kinds: ["comment_reply", "post_reactions"],
  },
  {
    key: "projects",
    title: "Новости моих проектов",
    kinds: ["project_news", "project_contribution", "raid_contribution"],
  },
  { key: "sms", title: "Личные сообщения из игры", kinds: ["sms"] },
  { key: "news", title: "Важные объявления", kinds: ["announcement"] },
  { key: "week", title: "Итоги недели", kinds: ["weekly_summary"] },
  {
    key: "staff",
    title: "Заявки и жалобы (модерация)",
    kinds: ["staff_application", "staff_report"],
  },
];
export const settingsGroup = (key: string) => GROUPS.find((g) => g.key === key);
export const groupOn = (p: Preferences, kinds: NotificationKind[]) =>
  kinds.some((kind) =>
    channelEnabled(p, NOTIFICATION_TYPES[kind][0], "telegram", kind),
  );

const QUIET = [
  null,
  ["22:00", "08:00"],
  ["23:00", "09:00"],
  ["00:00", "10:00"],
].map((hours) => ({ from: hours?.[0] ?? null, to: hours?.[1] ?? null }));
/** Hours that follow the present ones on the button; own hours from the site turn into "off". */
export const nextQuiet = (p: Preferences) =>
  QUIET[
    (QUIET.findIndex((q) => q.from === (p.quiet_from?.slice(0, 5) ?? null)) +
      1) %
      QUIET.length
  ];

export function settingsText(
  p: Preferences,
  staff: boolean,
  open: Open,
): Reply {
  const quiet = p.quiet_from
    ? `${p.quiet_from.slice(0, 5)}–${p.quiet_to!.slice(0, 5)}`
    : "нет";
  return {
    text: "<b>Что присылать?</b>\n\nНажмите, чтобы включить или выключить.",
    keys: [
      ...GROUPS.filter((g) => staff || g.key !== "staff").map((g) => [
        press(
          `${groupOn(p, g.kinds) ? "✅" : "⬜"} ${g.title}`,
          `set:${g.key}`,
        ),
      ]),
      [press(`Тихие часы: ${quiet}`, "set:quiet")],
      [
        press(
          p.telegram_mode === "digest"
            ? "Присылать: раз в день, в 18:00"
            : "Присылать: сразу",
          "set:mode",
        ),
      ],
      [
        open("Все настройки", "/dashboard/notifications/settings"),
        press("Отключить бота", "bot:off"),
      ],
    ],
  };
}

export const offText: Reply = {
  text: "<b>Отключить бота?</b>\n\nОн перестанет писать первым. Уведомления на сайте останутся.",
  keys: [[press("Отключить", "bot:off:yes"), press("Оставить", "set:open")]],
};

/* ---------------- notifications ---------------- */
export type Notice = {
  kind: string;
  label: string;
  title: string;
  href: string;
  deadline: string | null;
  event?: EventView;
};

/** One notification as its own message. */
export function noticeText(n: Notice, timeZone: string, open: Open): Reply {
  const e = n.event;
  if (!e)
    return {
      text: `<b>${esc(n.label)}</b>\n${esc(n.title)}`,
      keys: [[open("Открыть", n.href)]],
    };
  const lines = [`<b>${esc(n.label)}: ${esc(e.title)}</b>`];
  if (n.kind === "event_rescheduled" && e.rescheduledFrom)
    lines.push(
      `Было: ${when(e.rescheduledFrom, timeZone)}`,
      `Стало: ${when(e.startsAt, timeZone)}`,
      ...(e.joined ? ["", "Ваша запись сохранена."] : []),
    );
  else lines.push(when(e.startsAt, timeZone));
  if (n.kind === "event_cancelled" && e.cancelReason)
    lines.push(`Причина: ${esc(e.cancelReason)}`);
  if (n.deadline) lines.push(`Место до ${when(n.deadline, timeZone)}`);
  if (e.place && n.kind !== "event_cancelled")
    lines.push(`Где: ${esc(e.place)}`);
  const page = open("Открыть событие", n.href);
  const keys =
    n.kind === "event_rescheduled" && e.joined
      ? [
          [
            press("Приду", `ev:stay:${e.id}`),
            press("Не смогу", `ev:leave:${e.id}`),
          ],
          [page],
        ]
      : ["event_announced", "event_invited", "event_seat"].includes(n.kind)
        ? eventKeys(e, open)
        : [[page]];
  return { text: lines.join("\n"), keys };
}

/** Several notifications in one message, for those who asked for a digest. */
export const digestText = (
  items: Notice[],
  timeZone: string,
  open: Open,
): Reply => ({
  text: [
    "<b>MineOrt, что нового</b>",
    ...items.map((n) =>
      [
        `${esc(n.label)}: ${esc(n.event?.title ?? n.title)}`,
        n.event && !n.event.cancelled && when(n.event.startsAt, timeZone),
      ]
        .filter(Boolean)
        .join("\n"),
    ),
  ].join("\n\n"),
  keys: [[open("Открыть уведомления", "/dashboard/notifications")]],
});
