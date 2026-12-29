import Link from "next/link";
import {
  deleteCollectionAction,
  saveCollectionAction,
} from "@/app/actions/collections";
import { CopyButton } from "@/components/portal/copy-button";
import { PendingButton } from "@/components/social/pending-button";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageTitle } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/states";
import {
  MAX_PLACES,
  type Collection,
  type PlaceOption,
} from "@/lib/map/collections";
import { DIM_NAMES } from "@/lib/map/dims";
import type { MarkerDto } from "@/lib/map/markers";
import { plural } from "@/lib/site/plural";
import { mapHref } from "./mini-map";
import { PlacePicker } from "./place-picker";

const FIELD =
  "bg-paper text-ink border-line min-h-11 w-full rounded-xl border px-3 text-base font-normal";
const LABEL = "flex flex-col gap-1 text-sm font-medium";

export type CollectionTile = Pick<
  Collection,
  "id" | "title" | "description" | "visibility"
> & { places: number; author: string };

/** Collections of places made by players. */
export function CollectionList({ items }: { items: CollectionTile[] }) {
  if (!items.length)
    return (
      <EmptyState
        title="Подборок пока нет"
        description="Соберите места, которые стоит показать другим: маршрут для новичка, красивые виды, полезные лавки."
      />
    );
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((c) => (
        <li key={c.id}>
          <Link
            href={`/map/collections/${c.id}`}
            className="border-line bg-surface hover:border-brand-500 rounded-card flex h-full flex-col gap-1 border p-4"
          >
            <b className="font-semibold break-words">{c.title}</b>
            <span className="text-ink-muted text-sm">
              {plural(c.places, "место", "места", "мест")} · {c.author}
              {c.visibility === "private" && " · только я"}
            </span>
            {c.description && (
              <span className="mt-1 line-clamp-3 text-sm break-words">
                {c.description}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export type CollectionPlace = Pick<
  MarkerDto,
  "id" | "name" | "description" | "icon" | "dim"
>;

/** One collection: its places in the order of the author, each opens on the map. */
export function CollectionView({
  collection: c,
  author,
  places,
  mine,
  canDelete,
  url,
}: {
  collection: CollectionTile;
  author: string;
  places: CollectionPlace[];
  mine: boolean;
  canDelete: boolean;
  /** The full address, to share. */
  url: string;
}) {
  const here = `/map/collections/${c.id}`;
  return (
    <>
      <PageTitle>{c.title}</PageTitle>
      <p className="text-ink-muted mt-1">
        {plural(places.length, "место", "места", "мест")} · {author}
        {c.visibility === "private" && " · видите только вы"}
      </p>
      {c.description && (
        <p className="mt-3 max-w-[62ch] break-words whitespace-pre-line">
          {c.description}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {c.visibility === "public" && (
          <CopyButton text={url} label="Скопировать ссылку" />
        )}
        {mine && (
          <ButtonLink href={`${here}/edit`} variant="secondary">
            Изменить
          </ButtonLink>
        )}
        {canDelete && (
          <details className="open:w-full">
            <summary className="text-danger hover:bg-danger-bg rounded-btn inline-flex min-h-11 cursor-pointer list-none items-center px-3 text-sm">
              Удалить
            </summary>
            <form
              action={deleteCollectionAction}
              className="flex flex-wrap items-center gap-3 py-2 text-sm"
            >
              <input type="hidden" name="collection_id" value={c.id} />
              Подборка исчезнет, метки останутся на карте.
              <PendingButton variant="danger" pendingText="Удаляем…">
                Удалить подборку
              </PendingButton>
            </form>
          </details>
        )}
      </div>
      {!places.length && (
        <p className="text-ink-muted mt-5">
          В этой подборке нет мест, которые вы можете видеть.
        </p>
      )}
      <ol className="mt-5 grid gap-3 sm:grid-cols-2">
        {places.map((m, i) => (
          <li key={m.id}>
            <Link
              href={mapHref(m.id, here)}
              className="border-line bg-surface hover:border-brand-500 rounded-card flex h-full items-start gap-3 border p-4"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/map/ui/markers/${m.icon}.png`}
                alt=""
                width={32}
                height={32}
                className="pixelated shrink-0"
              />
              <span className="min-w-0">
                <b className="block font-semibold break-words">
                  {i + 1}. {m.name || "Без названия"}
                </b>
                {m.dim !== "overworld" && (
                  <span className="text-ink-muted block text-sm">
                    {DIM_NAMES[m.dim]}
                  </span>
                )}
                {m.description && (
                  <span className="text-ink-muted mt-1 line-clamp-3 block text-sm break-words">
                    {m.description}
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}

/** The form of a new collection and of an existing one. */
export function CollectionForm({
  value,
  options,
  places = [],
}: {
  value?: Collection;
  options: PlaceOption[];
  /** Chosen already. */
  places?: string[];
}) {
  return (
    <Card>
      <form action={saveCollectionAction} className="flex flex-col gap-4">
        {value && <input type="hidden" name="collection_id" value={value.id} />}
        <label className={LABEL}>
          Название
          <input
            name="title"
            required
            minLength={3}
            maxLength={80}
            defaultValue={value?.title}
            className={FIELD}
          />
        </label>
        <label className={LABEL}>
          Описание
          <textarea
            name="description"
            maxLength={500}
            rows={3}
            defaultValue={value?.description}
            className={`${FIELD} py-2`}
          />
        </label>
        <PlacePicker options={options} initial={places} max={MAX_PLACES} />
        <label className={LABEL}>
          Кто видит
          <select
            name="visibility"
            defaultValue={value?.visibility ?? "public"}
            className={FIELD}
          >
            <option value="public">Все</option>
            <option value="private">Только я</option>
          </select>
          <span className="text-ink-muted font-normal">
            Закрытые метки в открытой подборке увидят только те, кому вы их
            открыли.
          </span>
        </label>
        <PendingButton className="self-start" pendingText="Сохраняем…">
          Сохранить
        </PendingButton>
      </form>
    </Card>
  );
}
