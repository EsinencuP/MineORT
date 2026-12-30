import type { Metadata } from "next";
import { Composer } from "@/components/social/composer";
import { FeedComposerPanel } from "@/components/social/feed-composer-panel";
import { FeedFrame, FeedList } from "@/components/social/feed-frame";
import { NowColumn, TagList } from "@/components/social/now-column";
import { chronicleKinds, listChronicle } from "@/lib/community/chronicle";
import { discussionsEnabled } from "@/lib/community/discussions";
import { ButtonLink } from "@/components/ui/button";
import { Banner } from "@/components/ui/notice";
import { Page, PageHead } from "@/components/ui/page";
import { Pager } from "@/components/ui/pager";
import { TabLinks } from "@/components/ui/tab-links";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { isEnabled, requireFlag } from "@/lib/flags";
import { safely } from "@/lib/safe";
import { authorsOf } from "@/lib/social/authors";
import { listMyGallery } from "@/lib/social/gallery";
import { linkCard, linkedFrom } from "@/lib/social/linked";
import { worldNow } from "@/lib/social/now";
import { cleanTag } from "@/lib/social/rich-text";
import { listFeed, popularTags, type FeedFilter } from "@/lib/social/store";
import { getViewer } from "@/lib/social/viewer";
import { weave } from "@/lib/social/weave";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Лента" };

const FILTERS: { id: FeedFilter; label: string }[] = [
  { id: "all", label: "Всё" },
  { id: "news", label: "Новости" },
  { id: "posts", label: "Публикации" },
];

const OK_TEXTS = {
  posted: "Опубликовано.",
  edited: "Изменения сохранены.",
  deleted: "Публикация удалена.",
  pinned: "Закрепление изменено.",
  reported: "Жалоба отправлена. Модерация рассмотрит её в течение суток.",
};

export default async function SocialPage({
  searchParams,
}: PageProps<"/social">) {
  await requireFlag("ff_p1a");
  const sp = await searchParams;
  const advanced = discussionsEnabled();
  const viewer = await getViewer();
  const filter: FeedFilter =
    sp.f === "news" || sp.f === "posts"
      ? sp.f
      : sp.f === "following" && advanced && viewer.userId
        ? "following"
        : "all";
  const tag = cleanTag(sp.tag);
  const page = Math.min(
    1000,
    Math.max(0, Number.parseInt(String(sp.p ?? "0"), 10) || 0),
  );
  const through = advanced
    ? Math.min(
        10,
        Math.max(1, Number.parseInt(String(sp.through ?? "1"), 10) || 1),
      )
    : 1;
  const loadFeed = safely(
    "social feed",
    async () => {
      const pages = await Promise.all(
        Array.from({ length: through }, (_, i) =>
          listFeed(viewer, filter, page + i, tag),
        ),
      );
      return {
        posts: [
          ...new Map(
            pages
              .flatMap((result) => result.posts)
              .map((post) => [post.id, post]),
          ).values(),
        ],
        hasMore: pages.at(-1)?.hasMore ?? false,
      };
    },
    null,
  );
  const about =
    advanced && viewer.canPublish && typeof sp.about === "string"
      ? linkedFrom(sp.about)
      : null;
  const [feed, gallery, tiles, tags, lines, aboutCard, me] = await Promise.all([
    loadFeed,
    viewer.canPublish
      ? safely("my gallery", () => listMyGallery(viewer.userId!), [])
      : [],
    worldNow(viewer),
    safely("tags", () => popularTags(viewer), []),
    // what happened by itself belongs to the whole feed, not to one of its filters
    filter === "all" && !tag
      ? safely(
          "feed chronicle",
          async () =>
            (await listChronicle(viewer, chronicleKinds(), null)).lines,
          [],
        )
      : [],
    about && safely("post about", () => linkCard(viewer, about), null),
    viewer.canPublish
      ? safely("feed author", () => authorsOf([viewer.userId!]), null)
      : null,
  ]);
  const cards = new Map(
    advanced
      ? await Promise.all(
          (feed?.posts ?? []).map(
            async (post) =>
              [
                post.id,
                await safely(
                  "post link",
                  () => linkCard(viewer, post.linked),
                  null,
                ),
              ] as const,
          ),
        )
      : [],
  );
  const entries = weave(feed?.posts ?? [], lines, {
    first: page === 0,
    last: !feed?.hasMore,
  });
  const href = (f: FeedFilter, p = 0, count = 1) => {
    const q = new URLSearchParams();
    if (f !== "all") q.set("f", f);
    if (tag) q.set("tag", tag);
    if (p > 0) q.set("p", String(p));
    if (count > 1) q.set("through", String(count));
    const s = q.toString();
    return `/social${s ? `?${s}` : ""}`;
  };
  const back = href(filter, page, through);
  const filters = !advanced
    ? FILTERS
    : [
        ...FILTERS.filter((entry) => entry.id !== "posts"),
        ...(viewer.userId
          ? [{ id: "following" as const, label: "Подписки" }]
          : []),
      ];

  const nick = me?.get(viewer.userId!)?.nick ?? null;
  const isGuest = viewer.cls === "guest";

  return (
    <Page feedback={sp} okTexts={OK_TEXTS}>
      <PageHead
        title={tag ? `#${tag}` : "Лента"}
        action={
          tag && (
            <ButtonLink href="/social" variant="secondary">
              Вся лента
            </ButtonLink>
          )
        }
      />
      <FeedFrame
        now={
          <NowColumn tiles={tiles} chronicle={chronicleKinds().length > 0} />
        }
        tags={<TagList tags={tags} tag={tag} />}
      >
        {viewer.canPublish ? (
          <FeedComposerPanel
            key={`${aboutCard?.href ?? ""}:${sp.ok === "posted"}`}
            initiallyExpanded={!!aboutCard || sp.new === "1"}
            nick={nick}
          >
            <Composer
              viewer={viewer}
              gallery={gallery}
              back={back}
              advanced={advanced}
              published={sp.ok === "posted"}
              about={aboutCard}
              nick={nick}
              places={advanced && isEnabled("ff_p1c_atlas")}
            />
          </FeedComposerPanel>
        ) : (
          <Banner
            tone="info"
            action={
              isGuest ? (
                <ButtonLink href="/login?return_to=%2Fsocial">
                  Войти через Telegram
                </ButtonLink>
              ) : viewer.cls === "user" ? (
                <ButtonLink href="/onboarding/minecraft">
                  Доступ на сервер
                </ButtonLink>
              ) : null
            }
          >
            {isGuest
              ? "Гостям видны новости сервера. Записи игроков откроются после входа."
              : viewer.cls === "restricted"
                ? "Ваш допуск приостановлен: читать можно, писать нельзя."
                : "Писать в ленту могут участники сервера."}
          </Banner>
        )}
        <TabLinks
          label="Фильтр ленты"
          items={filters.map((f) => ({
            href: href(f.id),
            label: f.label,
            current: filter === f.id,
          }))}
        />

        {feed === null ? (
          <ErrorState
            title="Не удалось загрузить ленту"
            description="Это временная ошибка. Обновите страницу через минуту."
          />
        ) : entries.length === 0 ? (
          <EmptyState
            title={
              tag
                ? "С этим тегом пока ничего нет"
                : filter === "news"
                  ? "Новостей пока нет"
                  : "Здесь пока тихо"
            }
            description={
              viewer.canPublish
                ? "Покажите снимок или расскажите о планах."
                : "Как только появятся записи, они будут здесь."
            }
          />
        ) : (
          <FeedList
            entries={entries}
            cards={cards}
            viewer={viewer}
            back={back}
            advanced={advanced}
          />
        )}

        {feed?.hasMore && advanced && through < 10 ? (
          <ButtonLink
            href={href(filter, page, through + 1)}
            replace
            scroll={false}
            variant="secondary"
          >
            Показать ещё
          </ButtonLink>
        ) : (
          <Pager
            newer={page > 0 && href(filter, page - 1)}
            older={feed?.hasMore && href(filter, page + through)}
          />
        )}
      </FeedFrame>
    </Page>
  );
}
