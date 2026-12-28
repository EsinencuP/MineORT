import { BuildView, type BuildViewProps } from "@/components/builds/build-view";
import { WorkGrid } from "@/components/players/profile-view";
import { CommentList } from "@/components/social/thread";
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

const comment = (n: number, author: string, body: string) => ({
  id: String(n),
  author_id: author,
  author,
  nick: author,
  parent_id: null,
  body,
  pinned: false,
  created_at: inDays(-n),
  target_type: "build" as const,
  target_id: "1",
  unread: false,
});

const build = (): BuildViewProps => ({
  build: {
    id: "1",
    authorId: "demo",
    title: "Мельница в Медовой долине",
    description:
      "Крылья из белой шерсти, внутри склад и жилой этаж. Начинали вдвоём в середине декабря, крышу перекладывали трижды.",
    category: "farm",
    image: null,
    images: [],
    authors: [
      { name: "SunnyDay", nick: "SunnyDay" },
      { name: "Kai_Stone", nick: "Kai_Stone" },
    ],
    likes: 18,
    createdAt: inDays(-4),
    hidden: false,
    hiddenReason: null,
    mine: false,
    liked: true,
    bookmarked: false,
    invited: false,
    coAuthor: false,
    waiting: [],
    project: null,
    place: {
      id: "1",
      name: "Мельница",
      icon: "house",
      dim: "overworld",
      x: 128,
      z: 64,
    },
    markerId: "1",
  },
  viewer: { signedIn: true, canAct: true, canModerate: false },
  bookmarks: true,
  back: "/social/builds",
  comments: (
    <section>
      <h2 className="text-lg">Комментарии, 2</h2>
      <CommentList
        comments={[
          comment(2, "Noor_K", "Крыша лучше, чем у моего маяка."),
          comment(1, "demo", "Привезу пшеницу для склада в субботу."),
        ]}
        viewer={{ userId: "demo", canPublish: true }}
        type="build"
        id="1"
      />
    </section>
  ),
});

export const platformScreens: Record<string, () => React.ReactNode> = {
  profile: () => <ProfileView profile={open()} works={works} shots={[]} />,
  "profile-closed": () => (
    <ProfileView profile={closed()} works={[]} shots={[]} />
  ),
  builds: () => <WorkGrid works={works} />,
  build: () => <BuildView {...build()} />,
  "build-invited": () => (
    <BuildView
      {...build()}
      build={{ ...build().build, invited: true, place: null, liked: false }}
    />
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
