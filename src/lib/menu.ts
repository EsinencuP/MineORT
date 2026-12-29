import { isEnabled, type FlagName } from "./flags";

export type MenuItem = {
  label: string;
  href: string;
  flag?: FlagName;
  /** Other path prefixes that belong to this item (highlights it as the current section). */
  also?: string[];
  /** The Atlas icon in the side panel of the platform. */
  icon?: string;
  /** The name in the side panel, where the section is not written above it. */
  short?: string;
  /** Has a place of its own in the bottom bar of a phone; the other pages are under "Ещё". */
  dock?: boolean;
  children?: MenuItem[];
};

/**
 * The only list of sections of the site: the top menu of the page card, the side panel of the platform
 * and both phone menus read it, so one page never has two names
 * (docs/01-product/01-information-architecture.md, 3.1).
 */
export const MENU: MenuItem[] = [
  { label: "Главная", href: "/", icon: "house" },
  {
    label: "Общение",
    href: "/social",
    flag: "ff_p1a",
    children: [
      { label: "Лента", href: "/social", icon: "campfire", dock: true },
      { label: "Галерея", href: "/social/gallery", icon: "mountain" },
      {
        label: "Проекты",
        href: "/social/projects",
        icon: "crafting",
        dock: true,
      },
      {
        label: "События",
        href: "/social/calendar",
        flag: "ff_p1b_social",
        icon: "bell",
        dock: true,
      },
      {
        label: "Голосования",
        href: "/social/polls",
        flag: "ff_p1b_social",
        icon: "flag",
      },
      { label: "Хроника", href: "/social/chronicle", icon: "hourglass" },
    ],
  },
  { label: "Как играть", href: "/guide", icon: "question" },
  {
    label: "Карта",
    href: "/map",
    flag: "ff_p1c_atlas",
    icon: "compass",
    dock: true,
    also: ["/wiki"],
    children: [
      {
        label: "Карта мира",
        short: "Карта",
        href: "/map",
        icon: "compass",
        dock: true,
      },
      {
        label: "Энциклопедия",
        href: "/wiki",
        flag: "ff_community_wiki",
        icon: "book",
      },
      {
        label: "Подборки мест",
        href: "/map/collections",
        flag: "ff_community_collections",
        short: "Подборки",
        icon: "star",
      },
    ],
  },
  {
    label: "Игроки",
    href: "/players",
    flag: "ff_p1a",
    icon: "shield",
    also: ["/guilds"],
    children: [
      {
        label: "Каталог игроков",
        short: "Игроки",
        href: "/players",
        icon: "shield",
      },
      {
        label: "Гильдии",
        href: "/players?tab=guilds",
        flag: "ff_p1b_guilds",
        icon: "castle",
        also: ["/guilds"],
      },
    ],
  },
  { label: "Правила", href: "/rules", icon: "book" },
  { label: "Начать играть", href: "/start", icon: "portal" },
  {
    label: "Мой кабинет",
    href: "/dashboard",
    icon: "bed",
    children: [
      { label: "Обзор", href: "/dashboard", icon: "bed" },
      {
        label: "Настройки",
        href: "/dashboard?tab=settings",
        icon: "crafting",
      },
      {
        label: "Уведомления",
        href: "/dashboard/notifications",
        flag: "ff_community_notifications",
        icon: "exclamation",
      },
      {
        label: "Сообщения",
        href: "/dashboard/messages",
        flag: "ff_community_sms",
        icon: "letter_a",
      },
      {
        label: "Достижения",
        href: "/dashboard/progress",
        flag: "ff_community_progress",
        icon: "trophy",
      },
      {
        label: "Закладки",
        href: "/dashboard/bookmarks",
        flag: "ff_social_comments",
        icon: "heart",
      },
    ],
  },
];

/** Drops items whose flag is off; a parent with no visible children becomes a plain link. */
export function visibleMenu(
  items: MenuItem[] = MENU,
  env: Record<string, string | undefined> = process.env,
): MenuItem[] {
  return items
    .filter((item) => isEnabled(item.flag, env))
    .map((item) => {
      if (!item.children) return item;
      const children = visibleMenu(item.children, env);
      return { ...item, children: children.length > 1 ? children : undefined };
    });
}

export type RailGroup = { label: string; items: MenuItem[] };

/**
 * The side panel of the platform: every page of these sections at once, so nothing is a second menu
 * away. The pages of the cabinet are a group of their own.
 */
export function railMenu(env?: Record<string, string | undefined>) {
  const sections = visibleMenu(MENU, env);
  const group = (href: string): RailGroup[] => {
    const section = sections.find((item) => item.href === href);
    if (!section) return [];
    const items = section.children ?? [section];
    return [
      {
        label: section.label,
        items: items.map((item) => ({
          ...item,
          label: item.short ?? item.label,
        })),
      },
    ];
  };
  return {
    groups: [
      "/",
      "/social",
      "/map",
      "/players",
      "/guide",
      "/rules",
      "/start",
    ].flatMap(group),
    cabinet: group("/dashboard")[0],
  };
}

/** Whether the menu offers this page now: links to a page that is switched off are left out. */
export const pageIsOn = (href: string) =>
  visibleMenu([...MENU, ...MENU.flatMap((item) => item.children ?? [])]).some(
    (item) => item.href === href,
  );
