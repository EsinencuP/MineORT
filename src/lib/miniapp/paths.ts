import { safeReturnTo } from "@/lib/auth/session-policy";
import type { IconName } from "@/components/ui/icon";
import { activeIndex, type NavTarget } from "@/lib/nav/active";

/** The Mini App: five tabs of its own, everything else is the ordinary pages of the platform. */
export const TABS: (NavTarget & { label: string; icon: IconName })[] = [
  { label: "Главная", href: "/tg", icon: "home" },
  {
    label: "События",
    href: "/tg/events",
    icon: "calendar",
    also: ["/social/calendar"],
  },
  {
    label: "Входящие",
    href: "/tg/inbox",
    icon: "bell",
    also: ["/dashboard/notifications"],
  },
  { label: "Профиль", href: "/tg/me", icon: "user", also: ["/dashboard"] },
  {
    label: "Ещё",
    href: "/tg/more",
    icon: "menu",
    also: ["/social", "/players", "/guilds", "/wiki", "/map", "/guide"],
  },
];

export const tabOf = (pathname: string) =>
  activeIndex(TABS, pathname, new URLSearchParams());
/** On a tab itself there is nowhere to go back to. */
export const isTab = (pathname: string) =>
  TABS.some((tab) => tab.href === pathname);

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const OBJECTS: Record<string, (id: string) => string> = {
  event: (id) => `/social/calendar/${id}`,
  post: (id) => `/social/post/${id}`,
  build: (id) => `/social/builds/${id}`,
  project: (id) => `/social/projects/${id}`,
  marker: (id) => `/map?m=${id}`,
};
const PAGES: Record<string, string> = {
  events: "/tg/events",
  inbox: "/tg/inbox",
  profile: "/tg/me",
  map: "/map",
  wiki: "/wiki",
};

/** The page behind a link like t.me/<bot>?startapp=event_<id>; null for anything else. */
export function startPath(param: string | null | undefined): string | null {
  if (!param || !/^[\w-]{1,64}$/.test(param)) return null;
  if (Object.hasOwn(PAGES, param)) return PAGES[param];
  const [, type, id] = /^([a-z]+)_(.+)$/.exec(param) ?? [];
  if (type === "wiki" && /^[a-z_]+$/.test(id)) return `/wiki/${id}`;
  if (type === "player") return `/players/${id}`;
  return type && Object.hasOwn(OBJECTS, type) && ID.test(id)
    ? OBJECTS[type](id)
    : null;
}

/** Where to go after the sign-in: the page the button of the bot asked for, or the link. */
export function firstPath(
  search: string,
  startParam: string | null | undefined,
): string | null {
  const to = new URLSearchParams(search).get("to");
  const path = to ? safeReturnTo(to) : startPath(startParam);
  return path === "/tg" ? null : path;
}
