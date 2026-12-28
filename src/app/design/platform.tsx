import { BuildView, type BuildViewProps } from "@/components/builds/build-view";
import { WorkGrid } from "@/components/players/profile-view";
import { CommentList } from "@/components/social/thread";
import { ProfileView } from "@/components/players/profile-view";
import { PrivacyForm } from "@/components/players/privacy-form";
import {
  ProjectView,
  type ProjectViewProps,
} from "@/components/projects/project-view";
import type { ProjectDetail } from "@/lib/projects/store";
import type { StageStatus } from "@/lib/projects/work";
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

const project = (over: Partial<ProjectDetail> = {}): ProjectViewProps => ({
  project: {
    id: "1",
    title: "Железная дорога «Порт — Восток»",
    description:
      "Чтобы от причала до восточной станции доезжать за две минуты.",
    status: "in_progress",
    place: "От порта до восточной станции",
    dimension: "overworld",
    x: null,
    y: null,
    z: null,
    coverMediaId: null,
    progress: 60,
    openNeeds: 2,
    supporters: 3,
    authorId: "alex",
    authorName: "Alex_B",
    authorNick: "Alex_B",
    createdAt: inDays(-16),
    needs: [
      ["Рельсы", 1200, 640, 128],
      ["Каменные плиты", 2400, 2100, 0],
      ["Фонари", 96, 96, 0],
    ].map(([title, needed, done, pledged], n) => ({
      id: String(n),
      title: title as string,
      quantityNeeded: needed as number,
      quantityDone: done as number,
      unit: "",
      done: needed === done,
      pledged: pledged as number,
    })),
    supporterList: ["Noor_K", "Kai_Stone", "SunnyDay"].map((nick) => ({
      userId: nick,
      name: nick,
      nick,
      needTitle: nick === "SunnyDay" ? "Рельсы" : null,
      quantity: nick === "SunnyDay" ? 128 : null,
      note: "",
      mine: false,
    })),
    maxSupporters: null,
    cancelReason: null,
    routeMarkerId: "1",
    routeDone: 60,
    isAuthor: false,
    canManage: false,
    mySupport: null,
    ...over,
  },
  work: {
    stages: [
      ["Порт", "Станция и причал. Noor_K, 20 декабря", "done"],
      ["Спавн", "Рельсы дошли 27 декабря", "done"],
      ["Рыночная площадь", "Сбор в субботу, 2 января", "now"],
      ["Восточная станция", "Платформа готова, ждёт рельсы", "todo"],
    ].map(([title, note, status], n) => ({
      id: String(n),
      title,
      note,
      status: status as StageStatus,
      place: null,
      markerId: null,
    })),
    updates: [
      {
        id: "1",
        body: "Мост через реку готов, рельсы дошли до спавна.",
        createdAt: inDays(-1),
      },
      {
        id: "2",
        body: "Noor_K закончила западную станцию.",
        createdAt: inDays(-8),
      },
    ],
    waiting: over.isAuthor
      ? [
          {
            id: "1",
            needId: "0",
            need: "Рельсы",
            unit: "",
            name: "SunnyDay",
            quantity: 64,
            note: "В сундуке у западной станции",
            mine: false,
          },
        ]
      : [],
    brought: { alex: "Рельсы 512", Noor_K: "Каменные плиты 1 400" },
    route: {
      place: {
        id: "1",
        name: "Порт — Восток",
        icon: "minecart",
        dim: "overworld",
        x: 0,
        z: 0,
      },
      geometry: [
        [
          [-380, -40],
          [-240, -20],
          [-60, 40],
          [180, 60],
          [420, 130],
        ],
      ],
      done: 60,
    },
    routeMarkerId: "1",
    meeting: {
      id: "1",
      title: "Сбор на рыночной площади",
      startsAt: inDays(5),
    },
    canMeet: true,
  },
  viewer: { signedIn: true, canPublish: true },
  back: "/social/projects",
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
  project: () => <ProjectView {...project()} />,
  "project-owner": () => (
    <ProjectView {...project({ isAuthor: true, canManage: true })} />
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
