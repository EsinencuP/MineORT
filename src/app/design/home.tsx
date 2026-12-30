import { HomeView, type HomeProps } from "@/components/home/home-view";
import { Landing, type LandingProps } from "@/components/home/landing";
import {
  applicationLine,
  identityLine,
  membershipLine,
  whitelistLine,
} from "@/lib/dashboard/lines";
import { events } from "./platform";

// The start page on demonstration data: the public one for a guest, and the own one of a player on
// every step from the nick to the game.

const ago = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();

const guest = (): LandingProps => ({
  server: {
    status: "online",
    players: 6,
    maxPlayers: 20,
    version: "26.3",
    worldTime: 6_500,
  },
  events: events()
    .filter((e) => !e.past)
    .slice(0, 2)
    .map((e) => ({ ...e, joined: false })),
  projects: [
    {
      id: "1",
      title: "Железная дорога «Порт — Восток»",
      progress: 60,
      note: "В работе, осталось 2 пункта",
    },
    {
      id: "2",
      title: "Маяк на северном мысе",
      progress: 15,
      note: "Нужна помощь, осталось 4 пункта",
    },
  ],
  shots: ["house", "cherry", "snow"].map((art) => ({
    id: art,
    src: `/art/${art}.webp`,
    caption: "Снимок игрока",
  })),
});

const statuses = (
  application?: string,
  membership?: string,
  whitelist?: string,
  confirmed = false,
) => [
  { title: "Заявка", line: applicationLine(application) },
  { title: "Допуск", line: membershipLine(membership) },
  {
    title: "Доступ на сервере",
    line: whitelistLine(
      whitelist ? { desired: "on", applied_state: whitelist } : null,
    ),
  },
  { title: "Ник в игре", line: identityLine(confirmed) },
];

const player = (over: Partial<HomeProps> = {}): HomeProps => ({
  nick: "Kai_Stone",
  stage: "active",
  statuses: statuses("approved", "approved", "applied", true),
  supportContact: "@mineort_admin",
  server: {
    ...guest().server,
    worldTime: 13_000,
    roster: {
      state: "visible",
      nicknames: ["SunnyDay", "Noor_K", "LongNickname_16x", "Steve_01"],
    },
  },
  address: "play.mineort.example",
  has: { social: true, map: true, canPublish: true },
  events: guest().events.map((e, n) => ({ ...e, joined: n === 1 })),
  projects: [
    {
      id: "1",
      title: "Железная дорога «Порт — Восток»",
      progress: 60,
      note: "Поддерживаю. Железо: ещё 3 стака",
    },
    {
      id: "2",
      title: "Вишнёвый сад",
      progress: 35,
      note: "Автор. Все потребности закрыты",
    },
  ],
  poll: { question: "Где строим зимний рынок?", voted: false },
  posts: [
    {
      id: "1",
      name: "Ari_Fox",
      nick: "Ari_Fox",
      body: "В субботу обновляем сервер до 26.3. С 12:00 до 14:00 он будет закрыт.",
      createdAt: ago(5),
      image: null,
    },
    {
      id: "2",
      name: "SunnyDay",
      nick: "SunnyDay",
      body: "Закончили причал на восточном берегу. Лодки берите в сундуке слева, верните потом, пожалуйста.",
      createdAt: ago(28),
      image: "/art/house.webp",
    },
    {
      id: "3",
      name: "Noor_K",
      nick: "Noor_K",
      body: "Кто с нами в субботу? Нужны двое с луками.",
      createdAt: ago(40),
      image: null,
    },
  ],
  places: [
    { id: "1", name: "Маяк на мысе", icon: "lighthouse", dim: "overworld" },
    { id: "2", name: "Хаб порталов", icon: "portal", dim: "nether" },
  ],
  invitations: [],
  guild: {
    slug: "north",
    name: "Северный порт",
    tag: "NORD",
    color: "blue",
    rankName: "Мастер",
    level: 5,
  },
  stats: [
    { label: "В игре", value: "42 ч 15 мин" },
    { label: "Последний вход", value: "28 дек." },
    { label: "Событий", value: "3" },
    { label: "Достижений", value: "4" },
  ],
  ...over,
});

/** Somebody who does not play yet: nothing of their own is there. */
const novice = (over: Partial<HomeProps>) =>
  player({
    address: null,
    has: { social: true, map: true, canPublish: false },
    events: guest().events,
    server: { ...player().server, roster: { state: "restricted" } },
    projects: guest().projects,
    guild: null,
    stats: [],
    poll: null,
    ...over,
  });

const screens: Record<string, () => React.ReactNode> = {
  guest: () => <Landing {...guest()} />,
  empty: () => (
    <Landing
      server={{
        status: "unknown",
        players: null,
        maxPlayers: null,
        version: null,
        worldTime: null,
      }}
      events={[]}
      projects={[]}
      shots={[]}
    />
  ),
  new: () => (
    <HomeView
      {...novice({ nick: null, stage: "needs_nick", statuses: statuses() })}
    />
  ),
  pending: () => (
    <HomeView
      {...novice({
        stage: "application_pending",
        statuses: statuses("pending", "pending"),
      })}
    />
  ),
  preparing: () => (
    <HomeView
      {...novice({
        stage: "access_preparing",
        statuses: statuses("approved", "approved", "pending"),
      })}
    />
  ),
  code: () => (
    <HomeView
      {...novice({
        stage: "first_login_pending",
        statuses: statuses("approved", "approved", "applied"),
        address: "play.mineort.example",
      })}
    />
  ),
  player: () => <HomeView {...player()} />,
  invited: () => (
    <HomeView
      {...player({
        guild: null,
        events: [],
        projects: [],
        posts: [],
        places: [],
        stats: [],
        poll: null,
        invitations: [
          {
            id: "1",
            expiresAt: ago(-90),
            guild: {
              slug: "north",
              name: "Северный порт",
              tag: "NORD",
              color: "blue",
            },
          },
        ],
      })}
    />
  ),
};

export const homeScreen = (state: string) => screens[state]?.();
