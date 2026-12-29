import Link from "next/link";
import { bookmarkAction } from "@/app/actions/discussions";
import { PageTitle } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/states";

const KINDS = {
  post: { note: "Публикация", icon: "campfire" },
  media: { note: "Скриншот", icon: "sun" },
  build: { note: "Постройка", icon: "house" },
  marker: { note: "Место на карте", icon: "pin" },
} as const;

export type Bookmark = {
  id: string;
  type: keyof typeof KINDS;
  /** Null when the object is gone or closed for this player now. */
  title: string | null;
  href: string;
};

/** What the player has put aside, of every kind. */
export function BookmarksView({ items }: { items: Bookmark[] }) {
  return (
    <>
      <PageTitle>Закладки</PageTitle>
      <div className="mt-5">
        {items.length ? (
          <ul className="border-line bg-surface divide-line rounded-card divide-y border">
            {items.map((b) => (
              <li
                key={`${b.type}:${b.id}`}
                className="flex items-center gap-3 px-4 py-2.5"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/map/ui/markers/${KINDS[b.type].icon}.png`}
                  alt=""
                  width={28}
                  height={28}
                  className="pixelated shrink-0"
                />
                <span className="min-w-0 flex-1">
                  {b.title ? (
                    <Link
                      href={b.href}
                      className="line-clamp-2 font-semibold break-words underline-offset-4 hover:underline"
                    >
                      {b.title}
                    </Link>
                  ) : (
                    <span className="text-ink-muted">Больше недоступно</span>
                  )}
                  <span className="text-ink-muted block text-sm">
                    {KINDS[b.type].note}
                  </span>
                </span>
                <form action={bookmarkAction}>
                  <input type="hidden" name="type" value={b.type} />
                  <input type="hidden" name="target" value={b.id} />
                  <input
                    type="hidden"
                    name="return_to"
                    value="/dashboard/bookmarks"
                  />
                  <input type="hidden" name="remove" value="1" />
                  <button
                    aria-label={`Убрать из закладок: ${b.title ?? KINDS[b.type].note}`}
                    className="text-ink-muted hover:bg-well rounded-btn min-h-11 px-3 text-sm"
                  >
                    Убрать
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Закладок пока нет"
            description="Кнопка «В закладки» есть у публикаций, построек, снимков и меток на карте."
          />
        )}
      </div>
    </>
  );
}
