import { isEnabled, type FlagName } from "./flags";

export type MenuItem = {
  label: string;
  href: string;
  flag?: FlagName;
  /** Other path prefixes that belong to this item (highlights it as the current section). */
  also?: string[];
  /** Shown in the side panel of the platform (the bottom bar on a phone) with this Atlas icon. */
  icon?: string;
  children?: MenuItem[];
};

/**
 * The only list of sections of the site: the top menu, the phone menu and the row of pages inside a
 * section all read it, so one page never has two names (docs/01-product/01-information-architecture.md, 3.1).
 */
export const MENU: MenuItem[] = [
  { label: "Главная", href: "/" },
  {
    label: "Общение",
    href: "/social",
    flag: "ff_p1a",
    children: [
      { label: "Лента", href: "/social", icon: "campfire" },
      {
        label: "Постройки",
        href: "/social/builds",
        flag: "ff_community_builds",
        icon: "house",
        also: ["/social/projects"],
      },
      { label: "Галерея", href: "/social/gallery" },
      { label: "Проекты", href: "/social/projects" },
      {
        label: "События",
        href: "/social/calendar",
        flag: "ff_p1b_social",
        icon: "bell",
      },
      { label: "Голосования", href: "/social/polls", flag: "ff_p1b_social" },
      { label: "Хроника", href: "/social/chronicle" },
    ],
  },
  { label: "Как играть", href: "/guide" },
  {
    label: "Карта",
    href: "/map",
    flag: "ff_p1c_atlas",
    icon: "compass",
    also: ["/wiki"],
    children: [
      { label: "Карта мира", href: "/map" },
      { label: "Энциклопедия", href: "/wiki", flag: "ff_community_wiki" },
      {
        label: "Подборки мест",
        href: "/map/collections",
        flag: "ff_community_collections",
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
      { label: "Каталог игроков", href: "/players" },
      {
        label: "Гильдии",
        href: "/players?tab=guilds",
        flag: "ff_p1b_guilds",
        also: ["/guilds"],
      },
    ],
  },
  {
    label: "Личный кабинет",
    href: "/dashboard",
    children: [
      { label: "Обзор", href: "/dashboard" },
      {
        label: "Уведомления",
        href: "/dashboard/notifications",
        flag: "ff_community_notifications",
      },
      {
        label: "Сообщения",
        href: "/dashboard/messages",
        flag: "ff_community_sms",
      },
      {
        label: "Достижения",
        href: "/dashboard/progress",
        flag: "ff_community_progress",
      },
      {
        label: "Закладки",
        href: "/dashboard/bookmarks",
        flag: "ff_social_comments",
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

/** The side panel of the platform: the items of the menu that have an icon, in the same order. */
export const railMenu = (env?: Record<string, string | undefined>) =>
  visibleMenu(MENU, env)
    .flatMap((item) => [item, ...(item.children ?? [])])
    .filter((item) => item.icon);

/** Whether the menu offers this page now: links to a page that is switched off are left out. */
export const pageIsOn = (href: string) =>
  visibleMenu([...MENU, ...MENU.flatMap((item) => item.children ?? [])]).some(
    (item) => item.href === href,
  );

/** The section that starts at this address, with the pages that are switched on. */
export const sectionOf = (href: string) =>
  visibleMenu().find((item) => item.href === href);
