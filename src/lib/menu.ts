import type { IconName } from "@/components/ui/icon";
import { isEnabled, type FlagName } from "./flags";

export type MenuItem = {
  label: string;
  href: string;
  flag?: FlagName;
  /** Other path prefixes that belong to this page (highlights it as the current one). */
  also?: string[];
  icon: IconName;
  /** Other words people look for it by. */
  words?: string;
  /** Its caption in the bottom bar of a phone; the pages without one are under "Ещё". */
  dock?: string;
};

export type MenuBlock = MenuItem & {
  /** The pages of the block; a block without them is one page itself. */
  children?: MenuItem[];
  /** Its pages are shown from the start. */
  unfolded?: boolean;
};

/**
 * The only list of sections of the site. The side panel, the phone menu, the public page and the
 * Mini App read it, so one page never has two names
 * (docs/01-product/01-information-architecture.md, 3.1).
 */
export const MENU: MenuBlock[] = [
  { label: "Главная", href: "/", icon: "home", dock: "Главная" },
  {
    label: "Общение",
    href: "/social",
    flag: "ff_p1a",
    icon: "comment",
    unfolded: true,
    children: [
      {
        label: "Лента",
        href: "/social",
        words: "новости хроника записи посты",
        icon: "feed",
        dock: "Лента",
      },
      {
        label: "Чат",
        href: "/social/chat",
        flag: "ff_community_sms",
        words: "сообщения игра телеграм общий",
        icon: "chat",
      },
      {
        label: "Галерея",
        href: "/social/gallery",
        words: "скриншоты снимки постройки",
        icon: "image",
        also: ["/social/builds"],
      },
      {
        label: "Голосования",
        href: "/social/polls",
        flag: "ff_p1b_social",
        words: "опросы",
        icon: "poll",
      },
    ],
  },
  {
    label: "Планы",
    href: "/social/calendar",
    flag: "ff_p1a",
    words: "события проекты календарь стройки",
    icon: "calendar",
    also: ["/social/projects"],
    dock: "Планы",
  },
  {
    label: "Карта",
    href: "/map",
    flag: "ff_p1c_atlas",
    words: "метки места порталы мир",
    icon: "map",
    dock: "Карта",
  },
  {
    label: "Игроки",
    href: "/players",
    flag: "ff_p1a",
    words: "гильдии рекорды ники профиль участники",
    icon: "users",
    also: ["/guilds"],
  },
  {
    label: "Помощь",
    href: "/start",
    icon: "help",
    children: [
      {
        label: "Подключиться",
        href: "/start",
        words: "адрес сервер ip версия вход",
        icon: "play",
      },
      {
        label: "Как играть",
        href: "/guide",
        words: "гайд инструкция команды",
        icon: "book",
      },
      { label: "Правила", href: "/rules", icon: "rules" },
    ],
  },
];

export const INBOX = "/dashboard/notifications";

/** What belongs to the player alone: under their face, not among the sections. */
export const ACCOUNT: MenuItem[] = [
  {
    label: "Уведомления",
    href: INBOX,
    flag: "ff_community_notifications",
    words: "ответы оповещения",
    icon: "bell",
  },
  {
    label: "Сообщения",
    href: "/dashboard/messages",
    flag: "ff_community_sms",
    words: "личные переписка",
    icon: "mail",
  },
  {
    label: "Достижения",
    href: "/dashboard/progress",
    flag: "ff_community_progress",
    words: "титул тег цвет ника награды подвиги статистика сезоны",
    icon: "trophy",
  },
  {
    label: "Закладки",
    href: "/dashboard/bookmarks",
    flag: "ff_social_comments",
    words: "сохранённое избранное",
    icon: "bookmark",
  },
  {
    label: "Настройки",
    href: "/dashboard?tab=settings",
    words: "приватность профиль telegram тема выход аккаунт",
    icon: "settings",
    also: [
      "/dashboard/privacy",
      "/dashboard/notifications/settings",
      "/dashboard/calendar",
      "/dashboard/delete",
    ],
  },
];

type Env = Record<string, string | undefined>;

/** Drops the pages whose flag is off, and a block with none left; a block opens its first page. */
export function visibleMenu(env: Env = process.env): MenuBlock[] {
  return MENU.filter((block) => isEnabled(block.flag, env)).flatMap((block) => {
    if (!block.children) return [block];
    const children = block.children.filter((page) => isEnabled(page.flag, env));
    return children.length
      ? [{ ...block, href: children[0].href, children }]
      : [];
  });
}

export const visibleAccount = (env: Env = process.env) =>
  ACCOUNT.filter((page) => isEnabled(page.flag, env));

/** Every page of these blocks, one after another. */
export const pagesOf = (blocks: MenuBlock[]): MenuItem[] =>
  blocks.flatMap((block) => block.children ?? [block]);

/** Whether the site offers this page now: links to a page that is switched off are left out. */
export const pageIsOn = (href: string) =>
  [...pagesOf(visibleMenu()), ...visibleAccount()].some(
    (page) => page.href === href,
  );
