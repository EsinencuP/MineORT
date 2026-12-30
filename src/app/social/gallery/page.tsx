import type { Metadata } from "next";
import Link from "next/link";
import {
  addToGalleryAction,
  deleteGalleryItemAction,
  updateGalleryItemAction,
} from "@/app/actions/social";
import { PlaceField, type PlaceChoice } from "@/components/map/place-field";
import { GalleryCard } from "@/components/social/gallery-card";
import { AuthorFilter, GalleryTabs } from "@/components/social/gallery-tabs";
import { ImagePicker } from "@/components/social/image-picker";
import { PendingButton } from "@/components/social/pending-button";
import { buttonClass } from "@/components/ui/button-styles";
import { DialogButton, Menu } from "@/components/ui/menu";
import { Page, PageHead } from "@/components/ui/page";
import { Pager } from "@/components/ui/pager";
import { SearchForm } from "@/components/ui/search-form";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { StatusBadge } from "@/components/ui/status-badge";
import { isEnabled, requireFlag } from "@/lib/flags";
import { safely } from "@/lib/safe";
import {
  CATEGORIES,
  isCategory,
  listMyGallery,
  listPublicGallery,
} from "@/lib/social/gallery";
import { placeOf } from "@/lib/social/builds";
import { storageUsage } from "@/lib/social/media";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Галерея" };

const OK_TEXTS = {
  added: "Снимки добавлены.",
  saved: "Изменения сохранены.",
  visibility: "Видимость изменена.",
  removed: "Снимок удалён.",
  reported: "Жалоба отправлена. Модерация рассмотрит её в течение суток.",
  moderated: "Решение модератора сохранено.",
};

const GRID = "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4";
const LABEL = "flex flex-col gap-1.5 font-medium";
const FIELD = "field min-h-11 w-full font-normal";
const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} МБ`;

function CategoryField({ value }: { value: string }) {
  return (
    <label className={LABEL}>
      Категория
      <select name="category" defaultValue={value} className={FIELD}>
        {Object.entries(CATEGORIES).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

function VisibilityField({ value = "public" }: { value?: string }) {
  return (
    <label className={LABEL}>
      Кто видит
      <select name="visibility" defaultValue={value} className={FIELD}>
        <option value="public">Все</option>
        <option value="private">Только я</option>
      </select>
    </label>
  );
}

function AddButton() {
  return (
    <DialogButton
      label="Добавить снимки"
      icon="plus"
      className={buttonClass("primary")}
    >
      <form action={addToGalleryAction} className="flex flex-col gap-4">
        <ImagePicker max={10} withCaptions />
        <div className="grid gap-3 sm:grid-cols-2">
          <CategoryField value="build" />
          <VisibilityField />
        </div>
        {isEnabled("ff_p1c_atlas") && (
          <div className="flex flex-wrap gap-2">
            <PlaceField name="marker_id" />
          </div>
        )}
        <PendingButton pendingText="Добавляем…">
          Добавить в галерею
        </PendingButton>
      </form>
    </DialogButton>
  );
}

type Mine = Awaited<ReturnType<typeof listMyGallery>>[number] & {
  place: PlaceChoice | null;
};

function MyShot({ item: g }: { item: Mine }) {
  const id = <input type="hidden" name="media_id" value={g.id} />;
  return (
    <li className="border-line bg-surface rounded-card relative flex flex-col border">
      <Link href={`/social/gallery/${g.id}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/api/media/${g.id}?size=thumb`}
          alt={g.caption || "Мой снимок"}
          width={g.width}
          height={g.height}
          loading="lazy"
          className="bg-well aspect-[4/3] w-full rounded-t-[inherit] object-cover"
        />
      </Link>
      <div className="flex items-start gap-1 py-2 pr-1 pl-3">
        <div className="min-w-0 flex-1 py-1">
          <p className="line-clamp-2 leading-snug font-semibold break-words">
            {g.caption || CATEGORIES[g.category]}
          </p>
          {g.hidden ? (
            <>
              <StatusBadge tone="danger">Скрыто модерацией</StatusBadge>
              {g.hiddenReason && (
                <p className="text-danger text-sm">Причина: {g.hiddenReason}</p>
              )}
            </>
          ) : (
            <p className="text-ink-muted text-sm">
              {g.visibility === "public" ? "Видно всем" : "Только вам"}
            </p>
          )}
        </div>
        <Menu
          label="Действия со снимком"
          entries={[
            {
              label: "Изменить",
              icon: "edit",
              dialog: (
                <form
                  action={updateGalleryItemAction}
                  className="flex flex-col gap-3"
                >
                  {id}
                  <label className={LABEL}>
                    Подпись
                    <input
                      name="caption"
                      maxLength={200}
                      defaultValue={g.caption}
                      className={FIELD}
                    />
                  </label>
                  <CategoryField value={g.category} />
                  <VisibilityField value={g.visibility} />
                  {isEnabled("ff_p1c_atlas") && (
                    <div className="flex flex-wrap gap-2">
                      <PlaceField name="marker_id" value={g.place} />
                    </div>
                  )}
                  <PendingButton pendingText="Сохраняем…">
                    Сохранить
                  </PendingButton>
                </form>
              ),
            },
            {
              label: "Удалить",
              icon: "trash",
              danger: true,
              dialog: (
                <form
                  action={deleteGalleryItemAction}
                  className="flex flex-col gap-4"
                >
                  {id}
                  <p>
                    {g.usedIn > 0
                      ? `Снимок есть в записях (${g.usedIn}). Он исчезнет и оттуда, а тексты записей останутся.`
                      : "Снимок исчезнет сразу, файл будет удалён через 30 дней."}
                  </p>
                  <PendingButton variant="danger" pendingText="Удаляем…">
                    Удалить снимок
                  </PendingButton>
                </form>
              ),
            },
          ]}
        />
      </div>
    </li>
  );
}

/** The own pictures, each with the place it shows. */
async function myShots(userId: string): Promise<Mine[]> {
  const items = await listMyGallery(userId);
  const ids = [...new Set(items.flatMap((g) => g.markerId ?? []))];
  const places = new Map(
    await Promise.all(ids.map(async (id) => [id, await placeOf(id)] as const)),
  );
  return items.map((g) => ({
    ...g,
    place: (g.markerId && places.get(g.markerId)) || null,
  }));
}

export default async function GalleryPage({
  searchParams,
}: PageProps<"/social/gallery">) {
  await requireFlag("ff_p1a");
  const sp = await searchParams;
  const page = Math.max(0, Number.parseInt(String(sp.p ?? "0"), 10) || 0);
  const viewer = await getViewer();
  const mine = viewer.canPublish && sp.mine === "1";
  const str = (v: unknown, max = 40) =>
    typeof v === "string" ? v.slice(0, max) : "";
  const filter = {
    author: str(sp.author, 16),
    category: isCategory(str(sp.category)) ? str(sp.category) : "",
    page,
  };
  const [pub, own, usage] = await Promise.all([
    mine
      ? null
      : safely("public gallery", () => listPublicGallery(filter), null),
    mine ? safely("my gallery", () => myShots(viewer.userId!), null) : [],
    mine
      ? safely("storage usage", () => storageUsage(viewer.userId!), null)
      : null,
  ]);

  const href = (over: Partial<Record<"author" | "p", string | number>>) => {
    const q = new URLSearchParams();
    const all = {
      author: filter.author,
      category: filter.category,
      p: page,
      ...over,
    };
    for (const [k, v] of Object.entries(all)) if (v) q.set(k, String(v));
    return `/social/gallery${q.size ? `?${q}` : ""}`;
  };

  return (
    <Page feedback={sp} okTexts={OK_TEXTS}>
      <PageHead title="Галерея" action={viewer.canPublish && <AddButton />} />
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <GalleryTabs
          current={mine ? "mine" : "shots"}
          canPublish={viewer.canPublish}
        />
        {!mine && (
          <SearchForm
            action="/social/gallery"
            name="author"
            label="Ник автора"
            value={filter.author}
            maxLength={16}
            className="w-full lg:w-auto"
          >
            <select
              name="category"
              defaultValue={filter.category}
              aria-label="Категория"
              className="field min-h-11"
            >
              <option value="">Все категории</option>
              {Object.entries(CATEGORIES).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </SearchForm>
        )}
      </div>

      {mine ? (
        own === null ? (
          <ErrorState
            title="Не удалось загрузить ваши снимки"
            description="Обновите страницу через минуту."
          />
        ) : own.length === 0 ? (
          <EmptyState
            title="Вы ещё не добавили снимков"
            description="Добавьте первый: его увидят в общей галерее, если вы не скроете."
          />
        ) : (
          <>
            <ul className={GRID}>
              {own.map((g) => (
                <MyShot key={g.id} item={g} />
              ))}
            </ul>
            {usage && (
              <p className="text-ink-muted mt-5 text-sm">
                Занято {mb(usage.total)} из {mb(usage.totalLimit)}, за сутки
                загружено {mb(usage.day)} из {mb(usage.dayLimit)}.
              </p>
            )}
          </>
        )
      ) : (
        <>
          <AuthorFilter
            author={filter.author}
            clear={href({ author: "", p: 0 })}
          />
          {pub === null ? (
            <ErrorState
              title="Не удалось загрузить галерею"
              description="Обновите страницу через минуту."
            />
          ) : pub.items.length === 0 ? (
            <EmptyState
              title={
                filter.author || filter.category
                  ? "Ничего не нашли"
                  : "В галерее пока пусто"
              }
              description={
                filter.author || filter.category
                  ? "Проверьте ник или выберите «Все категории»."
                  : "Здесь появятся снимки игроков."
              }
            />
          ) : (
            <ul className={GRID}>
              {pub.items.map((g) => (
                <li key={g.id}>
                  <GalleryCard item={g} back={href({})} />
                </li>
              ))}
            </ul>
          )}
          <Pager
            newer={page > 0 && href({ p: page - 1 })}
            older={pub?.hasMore && href({ p: page + 1 })}
          />
        </>
      )}
    </Page>
  );
}
