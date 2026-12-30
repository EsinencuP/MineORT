import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { notFound } from "next/navigation";
import { moderateMediaAction, reportMediaAction } from "@/app/actions/social";
import { GalleryKeyNav } from "@/components/social/gallery-key-nav";
import { LinkedCard } from "@/components/social/linked-card";
import { PendingButton } from "@/components/social/pending-button";
import { BookmarkButton } from "@/components/social/toggles";
import { Icon } from "@/components/ui/icon";
import { Menu, type MenuEntry } from "@/components/ui/menu";
import { Page } from "@/components/ui/page";
import { StatusBadge } from "@/components/ui/status-badge";
import { discussionsEnabled, isBookmarked } from "@/lib/community/discussions";
import { requireFlag } from "@/lib/flags";
import { DIM_NAMES } from "@/lib/map/dims";
import { placeOf } from "@/lib/social/builds";
import { CATEGORIES, getGalleryItem } from "@/lib/social/gallery";
import { safeBack, withBack } from "@/lib/nav/back";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OK_TEXTS = {
  reported: "Жалоба отправлена. Модерация рассмотрит её в течение суток.",
  moderated: "Решение модератора сохранено.",
  saved: "Изменения сохранены.",
};

// The metadata and the page need the same record: read it once per request.
const loadItem = cache(async (id: string) =>
  getGalleryItem(await getViewer(), id),
);

export async function generateMetadata({
  params,
}: PageProps<"/social/gallery/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!UUID.test(id)) return { title: "Галерея" };
  const found = await loadItem(id).catch(() => null);
  return { title: found?.item.caption || "Скриншот" };
}

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Chisinau",
  }).format(new Date(iso));

export default async function GalleryItemPage({
  params,
  searchParams,
}: PageProps<"/social/gallery/[id]">) {
  await requireFlag("ff_p1a");
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const [viewer, found] = await Promise.all([getViewer(), loadItem(id)]);
  if (!found) notFound(); // hidden, private, deleted and unknown look the same
  const { item, prev, next, usedIn, isOwner } = found;
  // The list this screenshot was opened from, with its filters and page; a safe default otherwise.
  const listBack = safeBack(sp.back, ["/social/gallery"]);
  const back =
    listBack ?? (isOwner ? "/social/gallery?mine=1" : "/social/gallery");
  const here = withBack(`/social/gallery/${id}`, listBack);
  const bookmarks =
    discussionsEnabled() && viewer.userId && viewer.cls !== "restricted"
      ? await isBookmarked(viewer.userId, "media", id)
      : null;
  const place = await placeOf(item.markerId);
  const field = "field w-full font-normal";
  const label = "flex flex-col gap-1.5 font-medium";
  const ids = (
    <>
      <input type="hidden" name="media_id" value={item.id} />
      <input type="hidden" name="return_to" value={here} />
    </>
  );
  const entries: (MenuEntry | false)[] = [
    isOwner && {
      label: "Изменить или удалить",
      icon: "edit",
      href: "/social/gallery?mine=1",
    },
    !isOwner &&
      viewer.cls !== "guest" &&
      !item.hidden && {
        label: "Пожаловаться",
        icon: "flag",
        dialog: (
          <form action={reportMediaAction} className="flex flex-col gap-3">
            {ids}
            <label className={label}>
              Что не так?
              <textarea
                name="reason"
                required
                minLength={3}
                maxLength={500}
                rows={3}
                className={field}
              />
            </label>
            <PendingButton pendingText="Отправляем…">
              Отправить жалобу
            </PendingButton>
          </form>
        ),
      },
    viewer.canModerate && {
      label: item.hidden ? "Вернуть или удалить" : "Скрыть или удалить",
      icon: "shield",
      danger: true,
      dialog: (
        <form action={moderateMediaAction} className="flex flex-col gap-3">
          {ids}
          <label className={label}>
            Причина
            <input name="reason" className={`${field} min-h-11`} />
          </label>
          <div className="flex flex-wrap gap-2">
            <PendingButton
              name="action"
              value={item.hidden ? "unhide" : "hide"}
              variant="secondary"
              pendingText="…"
            >
              {item.hidden ? "Вернуть" : "Скрыть"}
            </PendingButton>
            <PendingButton
              name="action"
              value="delete"
              variant="danger"
              pendingText="…"
            >
              Удалить
            </PendingButton>
          </div>
        </form>
      ),
    },
  ];
  const step = (to: string, rel: "prev" | "next") => (
    <Link
      href={withBack(`/social/gallery/${to}`, listBack)}
      rel={rel}
      aria-label={rel === "prev" ? "Новее" : "Старее"}
      className={`bg-surface/90 text-ink hover:bg-surface rounded-btn absolute top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center shadow-md ${rel === "prev" ? "left-3" : "right-3"}`}
    >
      <Icon name={rel === "prev" ? "chevron-left" : "chevron-right"} />
    </Link>
  );

  return (
    <Page
      up={{ label: "Галерея", href: "/social/gallery" }}
      from={
        back !== "/social/gallery" ? { href: back, label: "К снимкам" } : null
      }
      feedback={sp}
      okTexts={OK_TEXTS}
    >
      <GalleryKeyNav
        prev={prev ? withBack(`/social/gallery/${prev}`, listBack) : null}
        next={next ? withBack(`/social/gallery/${next}`, listBack) : null}
        back={back}
      />
      <figure className="bg-well rounded-card relative overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/media/${item.id}`}
          alt={item.caption || `Снимок игрока ${item.owner}`}
          width={item.width}
          height={item.height}
          className="mx-auto max-h-[68vh] w-full object-contain"
        />
        {prev && step(prev, "prev")}
        {next && step(next, "next")}
      </figure>

      <div className="mt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className={item.caption ? "" : "sr-only"}>
            {item.caption || "Снимок"}
          </h1>
          <p>
            <Link
              href={`/players/${item.owner}`}
              className="font-semibold underline-offset-4 hover:underline"
            >
              {item.owner}
            </Link>
          </p>
          <p className="text-ink-muted text-sm">
            {CATEGORIES[item.category]}, {fmt(item.createdAt)}
          </p>
          {item.visibility === "private" && (
            <p className="mt-2">
              <StatusBadge>Видно только вам</StatusBadge>
            </p>
          )}
          {item.hidden && (
            <p className="text-danger mt-2">
              Скрыто модерацией
              {item.hiddenReason &&
                (isOwner || viewer.canModerate) &&
                `: ${item.hiddenReason}`}
            </p>
          )}
          {(isOwner || viewer.canModerate) && usedIn > 0 && (
            <p className="text-ink-muted text-sm">
              Есть в записях ленты: {usedIn}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center">
          {bookmarks !== null && (
            <BookmarkButton
              type="media"
              id={id}
              saved={bookmarks}
              back={here}
            />
          )}
          <Menu
            label="Действия со снимком"
            entries={entries.filter((entry) => !!entry)}
          />
        </div>
      </div>
      {place && (
        <div className="mt-4 max-w-md">
          <LinkedCard
            card={{
              href: `/map?m=${place.id}`,
              icon: "pin",
              kind: "Место на карте",
              title: place.name,
              note: DIM_NAMES[place.dim],
            }}
            back={here}
          />
        </div>
      )}
    </Page>
  );
}
