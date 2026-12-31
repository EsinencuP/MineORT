import "server-only";
import { createHash } from "node:crypto";
import { AccessError } from "@/lib/access/store";
import { messageFor } from "@/lib/access/messages";
import { findUserByTelegramId, getUserAccess } from "@/lib/auth/store";
import { confirmGameLogin } from "@/lib/bridge/login";
import { isEnabled } from "@/lib/flags";
import { getSettings } from "@/lib/guides/store";
import { CAN_CONNECT } from "@/lib/onboarding/stage";
import { getStageForUser } from "@/lib/onboarding/server";
import { listProjects } from "@/lib/projects/store";
import { getPublicServerInfo } from "@/lib/site/server-status";
import { authorsOf } from "@/lib/social/authors";
import { buildsEnabled, listBuilds } from "@/lib/social/builds";
import { SocialError } from "@/lib/social/errors";
import { changeEventSignup, getEvent, listUpcoming } from "@/lib/social/events";
import { playerViewer, type Viewer } from "@/lib/social/viewer";
import { ACHIEVEMENTS } from "./achievements";
import { playerStats } from "./activity";
import {
  beginGameBotLink,
  botStatus,
  connectBot,
  inBotChat,
  setBotChat,
  unlinkBot,
} from "./bot";
import {
  chatText,
  eventsText,
  eventText,
  groupOn,
  helpText,
  linkedText,
  nextQuiet,
  offerText,
  offText,
  opener,
  profileText,
  projectsText,
  serverText,
  settingsGroup,
  settingsText,
  statsText,
  strangerText,
  welcomeText,
  type Open,
  type Reply,
} from "./bot-text";
import {
  notificationPreferences,
  saveNotificationPreferences,
} from "./notifications";
import { withChannel } from "./preferences";
import { canReadChat, chatEnabled, readChat, say } from "./chat";
import { lookOfPlayer } from "./looks";
import { playerProgress } from "./progress";

export const miniAppEnabled = () => isEnabled("ff_telegram_miniapp");
export const botOpener = (): Open =>
  opener(process.env.APP_URL ?? "http://localhost:3000", miniAppEnabled());

type Player = {
  userId: string;
  name: string;
  nick: string | null;
  staff: boolean;
  viewer: Viewer;
};

/**
 * Whose chat this is. In a private chat the id of the chat is the id of the person, Telegram vouches
 * for it with the secret of the webhook, and the site knows it from the sign-in.
 */
async function playerOf(chat: number): Promise<Player | null> {
  const userId = await findUserByTelegramId(String(chat));
  if (!userId) return null;
  const access = await getUserAccess(userId);
  if (access.account_status !== "active") return null;
  const [names, viewer] = await Promise.all([
    authorsOf([userId]),
    playerViewer(userId),
  ]);
  const me = names.get(userId);
  return {
    userId,
    name: me?.nick ?? me?.name ?? "Игрок",
    nick: me?.nick ?? null,
    staff: access.site_role !== "player",
    viewer,
  };
}

async function server(p: Player | null, open: Open) {
  const [info, settings, stage] = await Promise.all([
    getPublicServerInfo(),
    getSettings(),
    p ? getStageForUser(p.userId) : null,
  ]);
  return serverText(
    {
      ...info,
      version: settings.minecraft_version || info.version,
      address:
        stage && CAN_CONNECT.has(stage.stage)
          ? settings.server_address || null
          : null,
    },
    open,
  );
}

const zoneOf = async (p: Player) =>
  (await notificationPreferences(p.userId)).timezone;

async function events(p: Player, open: Open) {
  const [list, zone] = await Promise.all([
    listUpcoming(p.viewer, 6),
    zoneOf(p),
  ]);
  return eventsText(list, zone, open);
}

async function profile(p: Player, open: Open) {
  const [stats, builds, progress, look, upcoming, zone] = await Promise.all([
    playerStats(p.userId),
    buildsEnabled() && p.nick ? listBuilds({ author: p.nick }, 24) : null,
    playerProgress(p.userId),
    lookOfPlayer(p.userId),
    isEnabled("ff_p1b_social") ? listUpcoming(p.viewer, 20) : [],
    zoneOf(p),
  ]);
  return profileText(
    {
      name: p.name,
      title: look.title && ACHIEVEMENTS[look.title].wear,
      playTime: stats.find((s) => s.metric === "play_seconds")?.text ?? null,
      builds: builds?.builds.length ?? 0,
      achievements: progress.awards.length,
      event: upcoming.find((e) => e.joined && !e.cancelled) ?? null,
    },
    zone,
    open,
    p.nick,
  );
}

async function settings(p: Player, open: Open): Promise<Reply> {
  if ((await botStatus(p.userId)) !== "connected") return offerText(p.name);
  return settingsText(await notificationPreferences(p.userId), p.staff, open);
}

async function gameCode(chat: number): Promise<Reply> {
  const code = await beginGameBotLink(chat);
  return {
    text: code
      ? `Введите в Minecraft:\n<code>/mineort link ${code}</code>\n\nКод действует 5 минут.`
      : "Код сейчас недоступен. Попробуйте позже.",
  };
}

async function loginCode(p: Player, digits: string): Promise<Reply> {
  try {
    await confirmGameLogin(p.userId, digits);
    return { text: "✅ Ник подтверждён. Возвращайтесь в игру!" };
  } catch (e) {
    if (!(e instanceof AccessError)) throw e;
    return { text: messageFor(e.code) ?? "Код не подошёл." };
  }
}

/** The words of a player went to the common chat: a mark on the message is enough. */
export const HEARD = "heard";
type Answer = Reply | typeof HEARD;

/** Telegram sends an update again when it gets no answer, and the message must stay one. */
function operationOf(chat: number, message: number) {
  const h = createHash("sha256").update(`${chat}:${message}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

async function speak(p: Player, operation: string, text: string) {
  try {
    await say(p.userId, "telegram", text, operation);
    await setBotChat(p.userId, true);
    return HEARD;
  } catch (e) {
    if (!(e instanceof SocialError)) throw e;
    return { text: messageFor(e.code) ?? "Сообщение не отправлено." };
  }
}

const CHAT_CLOSED: Reply = {
  text: "Чат открыт участникам сервера. Сначала нужен доступ.",
};
const lastWords = async (open: Open) => chatText(await readChat({}, 8), open);

/** /chat shows the last words and lets the player answer with plain text; /chat with words says them. */
async function chatCommand(
  p: Player,
  words: string,
  operation: string,
  open: Open,
): Promise<Answer> {
  if (!canReadChat(p.viewer)) return CHAT_CLOSED;
  if (words) return speak(p, operation, words);
  return (await setBotChat(p.userId, true))
    ? lastWords(open)
    : offerText(p.name);
}

/** The answer to a message in a private chat. */
export async function botCommand(
  chat: number,
  text: string,
  message: number,
): Promise<Answer> {
  const open = botOpener();
  const command = /^\/([a-z]+)(?:@\w+)?(?:\s|$)/.exec(text)?.[1];
  const player = await playerOf(chat);
  if (command === "help") return helpText(open);
  if (command === "server") return server(player, open);
  if (command === "atlas")
    return {
      text: "Карта мира: места, постройки, дороги и живые игроки.",
      keys: [[open("Открыть карту", "/map")]],
    };
  if (!player) return strangerText(open);
  const digits = /^\s*(\d{3})[\s-]?(\d{3})\s*$/.exec(text);
  if (digits) return loginCode(player, digits[1] + digits[2]);
  switch (command) {
    case "chat":
      if (chatEnabled())
        return chatCommand(
          player,
          text.replace(/^\/\S+\s*/, ""),
          operationOf(chat, message),
          open,
        );
      break;
    case "stop":
      await setBotChat(player.userId, false);
      return { text: "Готово. Вернуться в чат: /chat" };
    case "start":
      return (await botStatus(player.userId)) === "connected"
        ? welcomeText(player.name, open)
        : offerText(player.name);
    case "link":
      return gameCode(chat);
    case "profile":
      return profile(player, open);
    case "stats":
      return statsText(await playerStats(player.userId), open);
    case "events":
      if (isEnabled("ff_p1b_social")) return events(player, open);
      break;
    case "projects":
      if (isEnabled("ff_p1a")) {
        const { projects } = await listProjects(player.viewer);
        return projectsText(
          projects
            .filter((p) => p.status !== "done")
            .slice(0, 8)
            .map(({ id, title, progress }) => ({
              id,
              title,
              progress: progress ?? 0,
            })),
          open,
        );
      }
      break;
    case "settings":
    case "notifications":
      return settings(player, open);
  }
  if (!text.startsWith("/") && chatEnabled())
    return (await inBotChat(player.userId))
      ? speak(player, operationOf(chat, message), text)
      : {
          text: "Чтобы написать в общий чат, наберите /chat. Все команды: /help",
        };
  return { text: "Не понял. Список команд: /help" };
}

const SIGNUPS = {
  join: "join",
  leave: "leave",
  wait: "waitlist",
  confirm: "confirm",
  unwait: "leave_waitlist",
} as const;
type Signup = keyof typeof SIGNUPS;

async function eventButton(p: Player, action: string, id: string, open: Open) {
  let toast: string | undefined;
  if (action === "stay") return { toast: "Отлично, ждём вас!" };
  if (Object.hasOwn(SIGNUPS, action))
    try {
      await changeEventSignup(p.viewer, id, SIGNUPS[action as Signup]);
      toast = {
        join: "Готово",
        leave: "Запись отменена",
        wait: "Вы в очереди",
        confirm: "Место ваше",
        unwait: "Вы вышли из очереди",
      }[action as Signup];
    } catch (e) {
      if (!(e instanceof SocialError)) throw e;
      toast = messageFor(e.code) ?? "Не получилось.";
    }
  const [event, zone] = await Promise.all([getEvent(p.viewer, id), zoneOf(p)]);
  if (!event) return { toast: toast ?? "Событие больше не доступно." };
  if (action === "join" && event.requested)
    toast = "Заявка отправлена организатору";
  return { toast, reply: eventText(event, zone, open) };
}

async function settingsButton(p: Player, key: string, open: Open) {
  // the button may be older than the connection
  if (key === "open" || (await botStatus(p.userId)) !== "connected")
    return { reply: await settings(p, open) };
  const old = await notificationPreferences(p.userId);
  const group = settingsGroup(key);
  let next = old;
  if (group)
    next = withChannel(
      old,
      group.kinds,
      "telegram",
      !groupOn(old, group.kinds),
    );
  else if (key === "quiet") {
    const { from, to } = nextQuiet(old);
    next = { ...old, quiet_from: from, quiet_to: to };
  } else if (key === "mode")
    next = {
      ...old,
      telegram_mode: old.telegram_mode === "digest" ? "instant" : "digest",
    };
  if (next !== old) await saveNotificationPreferences(p.userId, next);
  return { reply: settingsText(next, p.staff, open) };
}

/** The answer to a button: a short line over the chat and the new text of the message. */
export async function botButton(
  chat: number,
  data: string,
): Promise<{ toast?: string; reply?: Reply }> {
  const open = botOpener();
  const player = await playerOf(chat);
  if (data === "srv") return { reply: await server(player, open) };
  if (!player) return { reply: strangerText(open) };
  const [area, action, id] = data.split(":");
  if (area === "ev" && isEnabled("ff_p1b_social")) {
    if (action === "list") return { reply: await events(player, open) };
    if (id) return eventButton(player, action, id, open);
  }
  if (area === "set") return settingsButton(player, action, open);
  if (area === "chat" && chatEnabled()) {
    if (!canReadChat(player.viewer)) return { reply: CHAT_CLOSED };
    await setBotChat(player.userId, true);
    return { reply: await lastWords(open) };
  }
  if (area === "bot") {
    if (action === "link") {
      await connectBot(player.userId, chat);
      return { toast: "Подключено", reply: linkedText(player.name) };
    }
    if (action === "stranger")
      return {
        reply: {
          text: "Хорошо, бот не подключён. Если с этого Telegram входил кто-то другой, откройте кабинет, выйдите из аккаунта на всех устройствах и напишите администратору.",
          keys: [[open("Личный кабинет", "/dashboard")]],
        },
      };
    if (action === "off") {
      if (id !== "yes") return { reply: offText };
      await unlinkBot(player.userId);
      return {
        reply: {
          text: "Бот отключён и больше не пишет первым. Вернуть его можно командой /start.",
        },
      };
    }
  }
  return { toast: "Эта кнопка устарела. Наберите /help" };
}
