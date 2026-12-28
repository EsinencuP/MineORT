import { ProfileView } from "@/components/players/profile-view";
import { PrivacyForm } from "@/components/players/privacy-form";
import { DEFAULT_PRIVACY } from "@/lib/community/privacy";
import type { Profile } from "@/lib/community/profile";

// Screens of the platform on demonstration data: the same components as on the real pages.

const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();

const closed = (): Profile => ({
  userId: "demo",
  mine: false,
  nickname: "Kai_Stone",
  since: null,
  guild_slug: null,
  guild_name: null,
  guild_tag: null,
  guild_color: null,
  rank_name: null,
  rank_level: null,
  bio: "",
  title: null,
  lastSeenAt: null,
  stats: [],
  achievements: [],
  events: [],
  projects: 0,
  posts: [],
});

const open = (): Profile => ({
  ...closed(),
  since: inDays(-42),
  guild_slug: "masons",
  guild_name: "Каменщики",
  guild_tag: "STN",
  guild_color: "#b57a4e",
  rank_name: "Мастер",
  rank_level: 4,
  bio: "Строю мосты и всё, что с них видно. Ищу напарников на железную дорогу.",
  title: "raid_contribution",
  lastSeenAt: inDays(0),
  stats: [
    { metric: "play_seconds", label: "Время в игре", text: "42 ч 15 мин" },
    { metric: "walked_blocks", label: "Пройдено блоков", text: "318 000" },
    { metric: "mined_blocks", label: "Сломано блоков", text: "61 000" },
  ],
  achievements: [
    { code: "marker", earnedAt: inDays(-40) },
    { code: "raid_contribution", earnedAt: inDays(-12) },
    { code: "build", earnedAt: inDays(-4) },
  ],
  events: [
    { id: "1", title: "Новогодняя ярмарка", startsAt: inDays(3), past: false },
    { id: "2", title: "Конкурс маяков", startsAt: inDays(-8), past: true },
  ],
  projects: 2,
  posts: [
    {
      id: "1",
      body: "Мост через ущелье готов. Приходите смотреть закат.",
      createdAt: inDays(-3),
    },
  ],
});

const works = [
  ["Мельница в Медовой долине", "с SunnyDay", "/art/meadow.webp"],
  ["Дом с садом", "30 ноября", "/art/house.webp"],
  ["Тропа к хребту", "8 декабря", null],
].map(([title, note, image], n) => ({
  id: String(n),
  href: "/social/builds",
  title: title!,
  note: note!,
  image,
}));

export const platformScreens: Record<string, () => React.ReactNode> = {
  profile: () => <ProfileView profile={open()} works={works} shots={[]} />,
  "profile-closed": () => (
    <ProfileView profile={closed()} works={[]} shots={[]} />
  ),
  privacy: () => (
    <>
      <h1 className="mb-5 text-3xl">Кто что видит</h1>
      <PrivacyForm
        value={{ ...DEFAULT_PRIVACY, title: "build" }}
        titles={["marker", "build"]}
        inGuild
      />
    </>
  ),
};
