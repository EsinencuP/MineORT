import { ButtonLink } from "@/components/ui/button";
import { BuildView, type BuildViewProps } from "@/components/builds/build-view";
import { WorkGrid } from "@/components/players/profile-view";
import { PageHead, PageTitle } from "@/components/ui/page";
import { ThreadView } from "@/components/social/thread";
import { ProfileView } from "@/components/players/profile-view";
import { PrivacyForm } from "@/components/players/privacy-form";
import {
  ProjectView,
  type ProjectViewProps,
} from "@/components/projects/project-view";
import { EventCalendar } from "@/components/events/calendar";
import { EventTile } from "@/components/events/event-tile";
import { EventView, type EventViewProps } from "@/components/events/event-view";
import type { ProjectDetail } from "@/lib/projects/store";
import { eventState } from "@/lib/social/event-rules";
import type { EventView as Event } from "@/lib/social/events";
import { dayIn, monthTitle } from "@/lib/site/calendar";
import { COMMUNITY_TZ } from "@/lib/site/dates";
import type { StageStatus } from "@/lib/projects/work";
import { DEFAULT_PRIVACY } from "@/lib/community/privacy";
import type { Profile } from "@/lib/community/profile";
import {
  InboxView,
  ReadAll,
  type InboxItem,
} from "@/components/notifications/inbox-view";
import { NotificationSettingsForm } from "@/components/notifications/settings-form";
import { TelegramCard } from "@/components/notifications/telegram-card";
import { DEFAULT_PREFERENCES } from "@/lib/community/preferences";
import { Card } from "@/components/ui/card";
import { BookmarksView } from "@/components/community/bookmarks-view";
import { ChronicleView } from "@/components/community/chronicle-view";
import { MessagesView } from "@/components/community/messages-view";
import { ProgressView } from "@/components/community/progress-view";
import {
  CollectionForm,
  CollectionList,
  CollectionView,
} from "@/components/map/collections";
import { AboutPostsView } from "@/components/social/about-posts";
import { Composer } from "@/components/social/composer";
import { FeedFrame, FeedList } from "@/components/social/feed-frame";
import { TabLinks } from "@/components/ui/tab-links";
import { FeedComposerPanel } from "@/components/social/feed-composer-panel";
import { NowColumn, TagList } from "@/components/social/now-column";
import { PostCard } from "@/components/social/post-card";
import { WikiArticle, WikiIndex } from "@/components/wiki/wiki-view";
import { WIKI, wikiEntry } from "@/lib/wiki/catalogue";
import type { PlaceOption } from "@/lib/map/collections";
import type { FeedPost } from "@/lib/social/store";
import type { Viewer } from "@/lib/social/viewer";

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
      <h2>Комментарии, 2</h2>
      <ThreadView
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

const me: Viewer = {
  userId: "demo",
  cls: "member",
  canPublish: true,
  canModerate: false,
} as Viewer;

const post: FeedPost = {
  id: "1",
  kind: "post",
  body: "Закончили причал на восточном берегу. Лодки берите в сундуке слева, верните потом, пожалуйста.",
  visibility: "public",
  pinned: false,
  createdAt: inDays(-1),
  editedAt: inDays(0),
  author: { id: "demo", name: "SunnyDay", nick: "SunnyDay" },
  images: [],
  likes: 7,
  liked: true,
  mine: true,
  comments: 3,
  linked: null,
  followingAuthor: false,
  bookmarked: false,
};

const collection = {
  id: "1",
  title: "Первый день на сервере",
  description:
    "Куда зайти новичку: еда, инструменты и дорога до портала. Весь путь занимает десять минут.",
  visibility: "public" as "public" | "private",
  places: 3,
  author: "SunnyDay",
};
const places: PlaceOption[] = [
  { id: "1", name: "Порт", icon: "boat", dim: "overworld" },
  { id: "2", name: "Общая ферма", icon: "house", dim: "overworld" },
  { id: "3", name: "Хаб порталов", icon: "portal", dim: "nether" },
  { id: "4", name: "Маяк", icon: "sun", dim: "overworld" },
];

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

const at = (days: number, hours: number) => {
  const d = new Date(Date.now() + days * 86_400_000);
  d.setUTCHours(hours, 0, 0, 0);
  return d;
};
const event = (
  id: number,
  title: string,
  days: number,
  hour: number,
  over: Partial<Event> = {},
): Event => ({
  id: String(id),
  title,
  description:
    "Прилавки, обмен редкостями и салют в полночь по серверу. Прилавок можно занять заранее: напишите Ari_Fox.",
  startsAt: at(days, hour).toISOString(),
  endsAt: at(days, hour + 2).toISOString(),
  durationMinutes: 120,
  place: "Рыночная площадь, 50 блоков от спавна",
  category: "meetup",
  seatsLimit: 20,
  attendees: 14,
  joined: false,
  organizerId: "demo",
  organizerName: "Ari_Fox",
  organizerNick: "Ari_Fox",
  organizerTz: "UTC",
  cancelled: false,
  cancelReason: null,
  rescheduledFrom: null,
  past: days < 0,
  started: days < 0,
  canManage: false,
  visibility: "public",
  markerId: "1",
  projectId: null,
  sequence: 0,
  updatedAt: at(-9, 0).toISOString(),
  reserved: 0,
  waiting: false,
  offeredUntil: null,
  rules:
    "На площади не сражаемся.\nПрилавок размером до 5 на 5 блоков.\nПосле ярмарки площадь возвращаем в прежний вид.",
  coverMediaId: null,
  results: "",
  hasResults: false,
  approval: false,
  publicList: true,
  requested: false,
  requests: 0,
  ...over,
});
export const events = () => [
  event(1, "Новогодняя ярмарка", 3, 17),
  event(2, "Стройка железной дороги", 5, 16, {
    category: "build",
    joined: true,
    seatsLimit: null,
    attendees: 5,
  }),
  event(3, "Поход в вишнёвую рощу", 12, 15, {
    category: "other",
    seatsLimit: 8,
    attendees: 8,
  }),
  event(4, "Конкурс маяков", -8, 16, {
    category: "contest",
    seatsLimit: null,
    attendees: 9,
    hasResults: true,
  }),
  event(5, "Вечер загадок", 3, 19, { seatsLimit: null, attendees: 2 }),
  event(6, "Разбор прилавков", 3, 20, { category: "build", joined: true }),
  event(7, "Салют", 3, 21, { category: "other" }),
];
const calendar = () => (
  <>
    <PageHead
      title="События"
      action={
        <ButtonLink href="/social/calendar/new">Новое событие</ButtonLink>
      }
    />
    <TabLinks
      label="Какие события"
      className="mb-5"
      items={["Месяц", "Все предстоящие", "Прошедшие"].map((label, n) => ({
        label,
        href: `/design/platform/events?n=${n}`,
        current: n === 0,
      }))}
    />
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <Card className="min-w-0 p-3 max-lg:order-2 sm:p-4">
        <h2 className="mb-2 flex min-h-11 items-center justify-center">
          {monthTitle(dayIn(COMMUNITY_TZ, at(3, 12)))}
        </h2>
        <EventCalendar
          day={dayIn(COMMUNITY_TZ, at(3, 12))}
          events={events().map((e) => ({ ...e, state: eventState(e).text }))}
          canCreate
        />
      </Card>
      <section className="min-w-0">
        <h2 className="mb-3">Впереди</h2>
        <ul className="grid gap-3">
          {events()
            .filter((e) => !e.past)
            .slice(0, 4)
            .map((e) => (
              <li key={e.id}>
                <EventTile event={e} />
              </li>
            ))}
        </ul>
      </section>
    </div>
  </>
);
const eventPage = (e: Event): EventViewProps => ({
  event: e,
  viewer: { signedIn: true, canPublish: true, organizer: e.canManage },
  advanced: true,
  place: {
    id: "1",
    name: "Рыночная площадь",
    icon: "house",
    dim: "overworld",
    x: 50,
    z: 0,
  },
  project: null,
  people: ["SunnyDay", "Noor_K", "Kai_Stone", "Steve_01"].map((nick) => ({
    id: nick,
    name: nick,
    nick,
  })),
  requests: e.requests
    ? ["Red_Fox", "Lena_12"].map((nick) => ({ id: nick, name: nick, nick }))
    : [],
  results: e.hasResults
    ? {
        images: [],
        winners: [
          ["SunnyDay", "Прилавок «Пчелиный двор», 9 голосов"],
          ["Noor_K", "Прилавок «Рыба и море», 7 голосов"],
          ["Kai_Stone", "Прилавок «Кузница», 5 голосов"],
        ].map(([nick, note], n) => ({
          userId: nick,
          place: n + 1,
          name: nick,
          nick,
          note,
        })),
      }
    : null,
  back: "/social/calendar",
});

const wikiDemo = () =>
  new Map(
    WIKI.slice(0, 19).map((e, n) => [
      e.code,
      {
        visitors: 1 + ((n * 5) % 13),
        firstAt: inDays(-30 + n),
        finder: n % 3 ? "SunnyDay" : null,
        mineAt: n % 2 ? null : inDays(-10),
      },
    ]),
  );

const notice = (
  n: number,
  kind: string,
  category: InboxItem["category"],
  title: string,
  over: Partial<InboxItem> & { scope?: string } = {},
): InboxItem => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  user_id: "demo",
  category,
  kind,
  target_type: "event",
  target_id: "1",
  due_at: inDays(-n / 3),
  read_at: n > 3 ? inDays(-1) : null,
  removed_at: null,
  target: {
    title,
    href: "/design/platform/event",
    deadline: kind === "event_seat" ? inDays(0.4) : null,
    scope: over.scope ?? "event:1",
  },
  ...over,
});
export const notices = () => [
  notice(1, "event_seat", "events", "Поход в вишнёвую рощу"),
  notice(2, "event_rescheduled", "events", "Стройка железной дороги"),
  notice(
    3,
    "announcement",
    "news",
    "В субботу обновляем сервер до 26.3. С 12:00 до 14:00 он будет закрыт.",
    { scope: "category:news" },
  ),
  notice(
    4,
    "comment_reply",
    "social",
    "Noor_K: «Заходите, лепестки ещё лежат»",
    {
      scope: "post:1",
    },
  ),
  notice(5, "achievement", "progress", "Первая постройка", {
    scope: "progress:1",
  }),
  notice(6, "project_contribution", "guilds", "Железная дорога до порта", {
    scope: "project:1",
  }),
];

export const platformScreens: Record<string, () => React.ReactNode> = {
  "event-requests": () => (
    <EventView
      {...eventPage(
        event(1, "Новогодняя ярмарка на спавне", 3, 17, {
          joined: true,
          canManage: true,
          approval: true,
          requests: 2,
        }),
      )}
    />
  ),
  notifications: () => (
    <>
      <PageHead
        title="Уведомления"
        action={<ReadAll back="/design/platform/notifications" />}
      />
      <InboxView
        items={notices()}
        canReply
        back="/design/platform/notifications"
      />
    </>
  ),
  "notification-settings": () => (
    <div className="flex flex-col gap-4">
      <h1>Настройки</h1>
      <TelegramCard state="none" available />
      <NotificationSettingsForm
        value={{
          ...DEFAULT_PREFERENCES,
          quiet_from: "23:00:00",
          quiet_to: "09:00:00",
        }}
        staff
        back="/design/platform/notification-settings"
      />
    </div>
  ),
  feed: () => (
    <>
      <PageHead title="Лента" />
      <FeedFrame
        tags={
          <TagList
            tag="порт"
            tags={["порт", "ледяная_дорога", "ищу_команду", "лодки"]}
          />
        }
        now={
          <NowColumn
            tiles={[
              {
                href: "#now-1",
                icon: "users",
                kind: "В игре",
                title: "6 из 20",
              },
              {
                href: "#now-2",
                icon: "calendar",
                kind: "Скоро",
                title: "Поход в древний город за отголосками",
                at: at(2, 19).toISOString(),
                note: "вы записаны",
              },
              {
                href: "#now-3",
                icon: "hammer",
                kind: "Нужна помощь",
                title: "Ледяная дорога",
                note: "готово 64%",
              },
              {
                href: "#now-4",
                icon: "pin",
                kind: "Новое на карте",
                title: "Маяк на мысе",
                note: "Верхний мир",
              },
            ]}
          />
        }
      >
        <FeedComposerPanel>
          <Composer
            viewer={me}
            gallery={[]}
            back="/design/platform/feed"
            advanced
            about={{
              href: "/social/projects/1",
              icon: "hammer",
              kind: "Проект",
              title: "Ледяная дорога",
              note: "Нужна помощь",
              markerId: "1",
            }}
          />
        </FeedComposerPanel>
        <TabLinks
          label="Фильтр ленты"
          items={["Всё", "Новости", "Подписки"].map((label, n) => ({
            label,
            href: `#filter-${n}`,
            current: n === 0,
          }))}
        />
        <FeedList
          viewer={me}
          back="/design/platform/feed"
          advanced
          cards={
            new Map([
              [
                "1",
                {
                  href: "/social/builds/1",
                  icon: "cube",
                  kind: "Постройка",
                  title: "Причал на восточном берегу",
                  markerId: "1",
                },
              ],
              [
                "2",
                {
                  href: "/social/calendar/1",
                  icon: "calendar",
                  kind: "Событие",
                  title: "Поход в древний город за отголосками",
                  startsAt: at(2, 19).toISOString(),
                },
              ],
            ])
          }
          entries={[
            {
              post: {
                ...post,
                body: "Закончили причал на восточном берегу, #порт готов. Лодки берите в сундуке слева, верните потом, пожалуйста.",
              },
            },
            {
              lines: [
                {
                  kind: "discovery",
                  title: "Вишнёвая роща",
                  who: "Steve_01",
                  at: at(-2, 12).toISOString(),
                  href: "#line-1",
                },
                {
                  kind: "project",
                  title: "Мост через залив",
                  who: "LongNickname_16x",
                  at: at(-2, 10).toISOString(),
                  href: "#line-2",
                },
              ],
            },
            {
              post: {
                ...post,
                id: "2",
                mine: false,
                author: { id: "2", name: "Noor_K", nick: "Noor_K" },
                body: "Кто с нами в субботу? Нужны двое с луками. #ищу_команду",
              },
            },
          ]}
        />
        <AboutPostsView
          canTell
          path="/social/projects/1"
          posts={[
            {
              ...post,
              id: "3",
              body: "Довели дорогу до деревни, осталось два поворота.",
            },
          ]}
        />
      </FeedFrame>
    </>
  ),
  chronicle: () => (
    <ChronicleView
      lines={(
        [
          [0, "build", "Чайный дом у водопада", "SunnyDay"],
          [0, "discovery", "Вишнёвая роща", "Steve_01"],
          [-1, "event", "Прогулка за лепестками", "Alex"],
          [-1, "discovery", "Древний город", null],
          [-3, "project", "Мост через залив", "LongNickname_16x"],
          [-3, "guild", "Строители севера", null],
          [-6, "player", "Newbie_7", null],
        ] as const
      ).map(([day, kind, title, who], i) => ({
        kind,
        title,
        who,
        at: at(day, 12).toISOString(),
        href: `/design/platform/chronicle#${i}`,
      }))}
      next={at(-7, 12).toISOString()}
      kinds={["discovery", "build", "project", "event", "guild", "player"]}
      kind={null}
      weeks={[
        {
          startsAt: at(-7, 0).toISOString(),
          numbers: { players: 14, builds: 3, events: 2, discoveries: 5 },
        },
        {
          startsAt: at(-14, 0).toISOString(),
          numbers: { players: 11, projects: 1 },
        },
      ]}
    />
  ),
  post: () => (
    <div className="mx-auto max-w-3xl">
      <h1 className="sr-only">Публикация</h1>
      <PostCard post={post} viewer={me} back="/social/post/1" advanced />
      <section className="mt-6">
        <h2>Комментарии, 2</h2>
        <ThreadView
          comments={[
            comment(2, "Noor_K", "Лестницу бы пошире."),
            comment(1, "demo", "Сделаем на выходных."),
          ]}
          viewer={me}
          type="post"
          id="1"
        />
      </section>
    </div>
  ),
  messages: () => (
    <MessagesView
      operation="demo"
      mode="limited"
      contacts={[
        { nick: "Noor_K", relation: "allow" },
        { nick: "LongNickname_16x", relation: "block" },
      ]}
      messages={[
        {
          id: "1",
          incoming: true,
          body: "Привет! Можно взять у тебя пшеницы для склада? Отдам рельсами.",
          created_at: inDays(0),
          peer: { name: "Kai_Stone", nick: "Kai_Stone" },
        },
        {
          id: "2",
          incoming: false,
          body: "Завтра в 19:00 у порта.",
          created_at: inDays(-1),
          peer: { name: "Alex_B", nick: "Alex_B" },
        },
      ]}
    />
  ),
  progress: () => (
    <ProgressView
      progress={{
        metrics: [
          { metric: "play_ticks", label: "Время в игре", text: "42 ч" },
          { metric: "mined", label: "Добыто блоков", text: "18 320" },
          { metric: "deaths", label: "Смерти", text: "14" },
          { metric: "walked", label: "Пройдено", text: "126 км" },
        ],
        awards: [
          { code: "marker", earned_at: inDays(-12) },
          { code: "build", earned_at: inDays(-4) },
        ],
      }}
      seasons={[]}
    />
  ),
  bookmarks: () => (
    <div className="mx-auto max-w-3xl">
      <BookmarksView
        items={[
          {
            id: "1",
            type: "build",
            title: "Мельница в Медовой долине",
            href: "/design/platform/build",
          },
          {
            id: "2",
            type: "post",
            title:
              "Собираем команду на экспедицию к океанскому монументу в субботу вечером",
            href: "/design/platform/post",
          },
          { id: "3", type: "marker", title: "Порт", href: "/map" },
          { id: "4", type: "media", title: null, href: "/social/gallery" },
        ]}
      />
    </div>
  ),
  collections: () => (
    <>
      <h1 className="mb-5">Подборки мест</h1>
      <CollectionList
        items={[
          collection,
          {
            ...collection,
            id: "2",
            title: "Мои заначки",
            description: "",
            visibility: "private",
            places: 1,
          },
        ]}
      />
    </>
  ),
  collection: () => (
    <CollectionView
      collection={collection}
      author="SunnyDay"
      places={places.map((p) => ({ ...p, description: "Вход с воды." }))}
      mine
      canDelete
      url="https://mineort.example/map/collections/1"
    />
  ),
  "collection-form": () => (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-4">Изменить подборку</h1>
      <CollectionForm
        value={{ ...collection, author_id: "demo", marker_ids: ["1", "2"] }}
        places={["1", "2"]}
        options={places}
      />
    </div>
  ),
  wiki: () => <WikiIndex facts={wikiDemo()} />,
  "wiki-article": () => (
    <WikiArticle
      entry={wikiEntry("cherry_grove")!}
      facts={wikiDemo()}
      places={[
        {
          id: "demo",
          name: "Розовый склон",
          icon: "flower",
          dim: "overworld",
          x: 120,
          z: 40,
        },
      ]}
      nearby={[
        {
          id: "1",
          href: "/design/platform/build",
          title: "Чайный дом у водопада",
          note: "Постройка, SunnyDay",
        },
        {
          id: "2",
          href: "/design/platform/event",
          title: "Прогулка за лепестками",
          note: "Событие, 3 января",
        },
      ]}
      here="/design/platform/wiki-article"
      hasMap
    />
  ),
  events: calendar,
  event: () => (
    <EventView
      {...eventPage(event(1, "Новогодняя ярмарка на спавне", 3, 17))}
    />
  ),
  "event-joined": () => (
    <EventView
      {...eventPage(
        event(1, "Новогодняя ярмарка на спавне", 3, 17, {
          joined: true,
          attendees: 15,
          canManage: true,
          visibility: "private",
        }),
      )}
    />
  ),
  "event-done": () => (
    <EventView
      {...eventPage(
        event(1, "Новогодняя ярмарка на спавне", -3, 17, {
          joined: true,
          attendees: 17,
          hasResults: true,
          results: "Пришли 17 человек, обменялись 40 раз.",
        }),
      )}
    />
  ),
  profile: () => <ProfileView profile={open()} works={works} shots={[]} />,
  "profile-closed": () => (
    <ProfileView profile={closed()} works={[]} shots={[]} />
  ),
  builds: () => (
    <>
      <PageTitle>Постройки</PageTitle>
      <div className="mt-5">
        <WorkGrid works={works} />
      </div>
    </>
  ),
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
      <h1 className="mb-5">Кто что видит</h1>
      <PrivacyForm
        value={{ ...DEFAULT_PRIVACY, title: "build" }}
        titles={["marker", "build"]}
        inGuild
      />
    </>
  ),
};
