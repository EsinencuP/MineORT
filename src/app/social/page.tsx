import type { Metadata } from "next";
import Link from "next/link";
import { Composer } from "@/components/social/composer";
import { FeedComposerPanel } from "@/components/social/feed-composer-panel";
import { FeedFrame, FeedList } from "@/components/social/feed-frame";
import { FeedMore } from "@/components/social/feed-more";
import { NowColumn } from "@/components/social/now-column";
import { chronicleKinds, listChronicle } from "@/lib/community/chronicle";
import { discussionsEnabled } from "@/lib/community/discussions";
import { ButtonLink } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { requireFlag } from "@/lib/flags";
import { safely } from "@/lib/safe";
import { listMyGallery } from "@/lib/social/gallery";
import { linkCard, linkedFrom } from "@/lib/social/linked";
import { worldNow } from "@/lib/social/now";
import { cleanTag } from "@/lib/social/rich-text";
import { listFeed, popularTags, type FeedFilter } from "@/lib/social/store";
import { getViewer } from "@/lib/social/viewer";
import { weave } from "@/lib/social/weave";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Сообщество" };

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
  liked: "Готово.",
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
  const [feed, gallery, tiles, tags, lines, aboutCard] = await Promise.all([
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
  const filters = advanced
    ? [
        ...(viewer.userId
          ? [{ id: "following" as const, label: "Подписки" }]
          : []),
        ...FILTERS.filter((entry) => entry.id !== "posts"),
      ]
    : FILTERS;

  const accessNotice = viewer.canPublish ? null : viewer.cls === "guest" ? (
    <div className="border-line bg-surface rounded-card flex flex-col items-start gap-3 border p-4 text-sm">
      <p>
        Гостям доступны официальные новости. Войдите, чтобы читать публикации
        игроков.
      </p>
      <ButtonLink href="/login" className="min-h-11 px-5 text-sm">
        Войти через Telegram
      </ButtonLink>
    </div>
  ) : (
    <p className="border-line bg-surface rounded-card border p-4 text-sm">
      {viewer.cls === "restricted"
        ? "Ваш допуск приостановлен: доступны только открытые публикации."
        : "Публиковать могут участники сервера. Получите допуск, и здесь появится форма публикации."}{" "}
      {viewer.cls === "user" && (
        <Link
          href="/onboarding/minecraft"
          className="text-brand-700 font-semibold underline underline-offset-4"
        >
          Получить допуск
        </Link>
      )}
    </p>
  );

  return (
    <div className="px-4 py-4 sm:px-8 sm:py-10">
      <FeedFrame
        now={
          <>
            {accessNotice}
            <NowColumn tiles={tiles} tags={tags} tag={tag} />
          </>
        }
        posting={
          viewer.canPublish && (
            <FeedComposerPanel
              key={`${aboutCard?.href ?? ""}:${sp.ok === "posted"}`}
              initiallyExpanded={!!aboutCard}
            >
              <Composer
                viewer={viewer}
                gallery={gallery}
                back={back}
                advanced={advanced}
                published={sp.ok === "posted"}
                about={aboutCard}
              />
            </FeedComposerPanel>
          )
        }
        header={
          <>
            <p className="eyebrow hidden sm:block">Сообщество</p>
            <h1 className="text-[clamp(1.75rem,5vw,2.8rem)] leading-tight sm:mt-2">
              Что нового в MineOrt
            </h1>
            <p className="text-ink-muted mt-2 hidden sm:block">
              Новости сервера и истории игроков: постройки, находки, планы.
            </p>
            {tag && (
              <p className="mt-4 flex flex-wrap items-center gap-3">
                <b className="text-xl break-all">#{tag}</b>
                <Link
                  href="/social"
                  className="text-brand-700 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
                >
                  Показать всю ленту
                </Link>
              </p>
            )}

            <nav
              aria-label="Фильтр ленты"
              className="mt-5 flex flex-wrap items-center gap-2"
            >
              {filters.map((f) => (
                <Link
                  key={f.id}
                  href={href(f.id)}
                  aria-current={filter === f.id ? "page" : undefined}
                  className={`rounded-btn inline-flex min-h-11 items-center px-4 text-sm font-semibold transition-colors ${
                    filter === f.id
                      ? "bg-brand-600 text-on-brand"
                      : "border-line hover:bg-brand-50 border"
                  }`}
                >
                  {f.label}
                </Link>
              ))}
              {advanced && viewer.userId && (
                <Link
                  href="/dashboard/bookmarks"
                  className="text-brand-700 text-sm underline"
                >
                  Закладки
                </Link>
              )}
            </nav>
          </>
        }
      >
        <Notice error={sp.error} ok={sp.ok} okTexts={OK_TEXTS} />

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
                ? "Опубликуйте первую запись: покажите скриншот или расскажите о планах."
                : "Как только появятся публикации, они будут здесь."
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

        {feed && (page > 0 || feed.hasMore) && (
          <div className="flex items-center justify-between">
            {page > 0 ? (
              <Link
                href={href(filter, page - 1)}
                className="text-brand-700 min-h-11 py-2 font-semibold underline underline-offset-4"
              >
                ← Новее
              </Link>
            ) : (
              <span />
            )}
            {feed.hasMore && advanced && through < 10 && (
              <FeedMore href={href(filter, page, through + 1)} />
            )}
            {feed.hasMore && (!advanced || through === 10) && (
              <Link
                href={href(filter, page + through)}
                className="text-brand-700 min-h-11 py-2 font-semibold underline underline-offset-4"
              >
                Старше →
              </Link>
            )}
          </div>
        )}
      </FeedFrame>
    </div>
  );
}
