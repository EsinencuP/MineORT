import { HomeView, type HomeProps } from "@/components/home/home-view";
import { visibleMenu } from "@/lib/menu";
import { ctaFor } from "@/lib/onboarding/stage";
import { events } from "./platform";

// The start page on demonstration data: a guest, a new player, a player who is back.

const ago = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();

const guest = (): HomeProps => ({
  blocks: visibleMenu(),
  server: {
    status: "online",
    players: 6,
    maxPlayers: 20,
    version: "26.3",
    worldTime: 13_500,
    roster: { state: "restricted" },
  },
  address: null,
  player: null,
  step: ctaFor("guest"),
  code: false,
  events: events().slice(0, 2),
  projects: [
    {
      id: "1",
      title: "Железная дорога «Порт — Восток»",
      progress: 60,
      openNeeds: 2,
    },
  ],
  poll: null,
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
});

const player = (): HomeProps => ({
  ...guest(),
  player: { nick: "Kai_Stone" },
  step: null,
  address: "play.mineort.example",
  server: {
    ...guest().server,
    roster: {
      state: "visible",
      nicknames: ["SunnyDay", "Noor_K", "LongNickname_16x", "Steve_01"],
    },
  },
  poll: { question: "Где строим зимний рынок?", voted: false },
});

export const homeScreens: Record<string, () => HomeProps> = {
  guest,
  step: () => ({
    ...player(),
    player: { nick: null },
    step: ctaFor("needs_nick"),
    address: null,
    server: guest().server,
    poll: null,
  }),
  code: () => ({
    ...player(),
    step: ctaFor("first_login_pending"),
    code: true,
  }),
  player,
  empty: () => ({
    ...guest(),
    server: {
      status: "unknown",
      players: null,
      maxPlayers: null,
      version: null,
      worldTime: null,
      roster: { state: "unavailable" },
    },
    events: [],
    projects: [],
    posts: [],
    places: [],
  }),
};

export const homeScreen = (state: string) =>
  homeScreens[state] && <HomeView {...homeScreens[state]()} />;
