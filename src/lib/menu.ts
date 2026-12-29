import type { IconName } from "@/components/ui/icon";
import { isEnabled, type FlagName } from "./flags";

export type MenuItem = {
  label: string;
  href: string;
  flag?: FlagName;
  /** Other path prefixes that belong to this page (highlights it as the current one). */
  also?: string[];
  icon: IconName;
  /** Its caption in the bottom bar of a phone; the pages without one are under "Ещё". */
  dock?: string;
};

export type MenuBlock = Omit<MenuItem, "dock"> & { children?: MenuItem[] };

/** The pages of the cabinet stand apart: at the bottom of the panel, under the face of the player. */
export const CABINET = "/dashboard";

/**
 * The only list of sections of the site: main blocks and the pages inside them. The side panel, the
 * phone menu and the home page read it, so one page never has two names
 * (docs/01-product/01-information-architecture.md, 3.1).
 */
export const MENU: MenuBlock[] = [
  {
    label: "Главная",
    href: "/",
    icon: "home",
    children: [{ label: "Главная", href: "/", icon: "home", dock: "Главная" }],
  },
  {
    label: "Общение",
    href: "/social",
    flag: "ff_p1a",
    icon: "feed",
    children: [
      { label: "Лента", href: "/social", icon: "feed", dock: "Лента" },
      {
        label: "Галерея",
        href: "/social/gallery",
        icon: "image",
        also: ["/social/builds"],
      },
      { label: "Хроника", href: "/social/chronicle", icon: "hourglass" },
    ],
  },
  {
    label: "Планы",
    href: "/social/calendar",
    flag: "ff_p1a",
    icon: "calendar",
    children: [
      {
        label: "События",
        href: "/social/calendar",
        flag: "ff_p1b_social",
        icon: "calendar",
        dock: "События",
      },
      { label: "Проекты", href: "/social/projects", icon: "hammer" },
      {
        label: "Голосования",
        href: "/social/polls",
        flag: "ff_p1b_social",
        icon: "poll",
      },
    ],
  },
  {
    label: "Карта",
    href: "/map",
    flag: "ff_p1c_atlas",
    icon: "map",
    children: [
      { label: "Карта мира", href: "/map", icon: "map", dock: "Карта" },
      {
        label: "Энциклопедия",
        href: "/wiki",
        flag: "ff_community_wiki",
        icon: "book",
      },
      {
        label: "Подборки",
        href: "/map/collections",
        flag: "ff_community_collections",
        icon: "layers",
      },
    ],
  },
  {
    label: "Игроки",
    href: "/players",
    flag: "ff_p1a",
    icon: "users",
    children: [
      { label: "Игроки", href: "/players", icon: "users" },
      {
        label: "Гильдии",
        href: "/players?tab=guilds",
        flag: "ff_p1b_guilds",
        icon: "shield",
        also: ["/guilds"],
      },
    ],
  },
  {
    label: "Помощь",
    href: "/start",
    icon: "help",
    children: [
      { label: "Подключиться", href: "/start", icon: "play" },
      { label: "Как играть", href: "/guide", icon: "help" },
      { label: "Правила", href: "/rules", icon: "rules" },
    ],
  },
  {
    label: "Кабинет",
    href: CABINET,
    icon: "user",
    children: [
      { label: "Обзор", href: CABINET, icon: "user" },
      {
        label: "Уведомления",
        href: "/dashboard/notifications",
        flag: "ff_community_notifications",
        icon: "bell",
      },
      {
        label: "Сообщения",
        href: "/dashboard/messages",
        flag: "ff_community_sms",
        icon: "mail",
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
        icon: "bookmark",
      },
      {
        label: "Настройки",
        href: "/dashboard?tab=settings",
        icon: "settings",
        also: [
          "/dashboard/privacy",
          "/dashboard/notifications/settings",
          "/dashboard/calendar",
          "/dashboard/delete",
        ],
      },
    ],
  },
];

export type VisibleBlock = MenuBlock & { children: MenuItem[] };

/** Drops the pages whose flag is off, and a block with none left; a block opens its first page. */
export function visibleMenu(
  env: Record<string, string | undefined> = process.env,
): VisibleBlock[] {
  return MENU.filter((block) => isEnabled(block.flag, env)).flatMap((block) => {
    const children = (block.children ?? []).filter((item) =>
      isEnabled(item.flag, env),
    );
    return children.length
      ? [{ ...block, href: children[0].href, children }]
      : [];
  });
}

/** Whether the menu offers this page now: links to a page that is switched off are left out. */
export const pageIsOn = (href: string) =>
  visibleMenu().some((block) =>
    block.children.some((item) => item.href === href),
  );
