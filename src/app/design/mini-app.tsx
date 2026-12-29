import { MiniDock } from "@/components/miniapp/dock";
import { MiniAppEntry } from "@/components/miniapp/entry";
import {
  EventsTab,
  HomeView,
  MeTab,
  MoreTab,
} from "@/components/miniapp/views";
import { InboxView } from "@/components/notifications/inbox-view";
import { ctaFor } from "@/lib/onboarding/stage";
import { events, notices } from "./platform";

// The Mini App on demonstration data; the real pages are in src/app/tg.
const online = {
  status: "online",
  players: 7,
  maxPlayers: 40,
  version: "26.3",
} as const;
const upcoming = () => events().filter((e) => !e.past);
const home = {
  name: "Steve_01",
  nick: "Steve_01",
  step: null,
  server: online,
  address: "play.example.org",
  code: false,
  offerBot: false,
  notices: [],
  news: [
    {
      id: "1",
      text: "В субботу обновляем сервер до 26.3. С 12:00 до 14:00 он будет закрыт.",
    },
  ],
};
const at = (tab: number, body: React.ReactNode) => (
  <>
    {body}
    <MiniDock current={tab} unread={3} />
  </>
);

export const miniAppScreens: Record<string, () => React.ReactNode> = {
  entry: () => <MiniAppEntry bot="mineort_demo_bot" />,
  home: () =>
    at(
      0,
      <HomeView
        {...home}
        event={upcoming()[0]}
        notices={notices().slice(0, 2)}
      />,
    ),
  "home-new": () =>
    at(
      0,
      <HomeView
        {...home}
        name="Ann Lee"
        nick={null}
        address={null}
        step={ctaFor("needs_nick")}
        offerBot
        event={null}
      />,
    ),
  "home-code": () =>
    at(
      0,
      <HomeView
        {...home}
        step={ctaFor("first_login_pending")}
        code
        event={upcoming()[1]}
        news={[]}
      />,
    ),
  events: () => at(1, <EventsTab events={upcoming()} canCreate />),
  inbox: () =>
    at(
      2,
      <>
        <h1 className="mb-4 text-[1.6rem] leading-tight">Входящие</h1>
        <InboxView items={notices()} canReply back="/design/tg/inbox" />
      </>,
    ),
  me: () =>
    at(
      3,
      <MeTab
        name="Steve_01"
        nick="Steve_01"
        title="explorer"
        guild={{ name: "Каменщики", slug: "masons" }}
        stats={[
          { label: "В игре", text: "27 ч" },
          { label: "Пройдено", text: "184 км" },
          { label: "Добыто блоков", text: "12 480" },
          { label: "Открыто биомов", text: "14" },
        ]}
        achievements={["marker", "build", "explorer"]}
        code
        links={[
          {
            href: "/design/platform/profile",
            label: "Как меня видят другие",
            icon: "shield",
          },
          {
            href: "/design/platform/privacy",
            label: "Кто что видит",
            icon: "key",
          },
          {
            href: "/design/platform/notification-settings",
            label: "Что присылать",
            icon: "bell",
          },
        ]}
      />,
    ),
  more: () =>
    at(
      4,
      <MoreTab
        places={[
          { href: "/map", label: "Карта", icon: "compass" },
          { href: "/wiki", label: "Энциклопедия", icon: "book" },
          { href: "/social", label: "Лента", icon: "campfire" },
          { href: "/social/builds", label: "Постройки", icon: "house" },
          { href: "/social/projects", label: "Проекты", icon: "anvil" },
          { href: "/social/gallery", label: "Галерея", icon: "sun" },
          { href: "/social/polls", label: "Голосования", icon: "flag" },
          { href: "/players", label: "Игроки", icon: "shield" },
          { href: "/players?tab=guilds", label: "Гильдии", icon: "castle" },
        ]}
        help={[
          { href: "/guide", label: "Как играть", icon: "question" },
          { href: "/start", label: "Как подключиться", icon: "portal" },
        ]}
        staff
      />,
    ),
};
