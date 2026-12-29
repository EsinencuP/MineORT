import Link from "next/link";
import { bookmarkAction } from "@/app/actions/discussions";
import { Icon } from "@/components/ui/icon";
import { PageTitle } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/states";

const KINDS = {
  post: { note: "Запись", icon: "feed" },
  media: { note: "Снимок", icon: "image" },
  build: { note: "Постройка", icon: "cube" },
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
                <Icon
                  name={KINDS[b.type].icon}
                  size={24}
                  className="text-ink-muted"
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
                    title="Убрать из закладок"
                    className="text-brand-700 hover:bg-well rounded-btn inline-flex size-11 items-center justify-center"
                  >
                    <Icon name="bookmark" size={24} filled />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="Закладок пока нет"
            description="Флажок есть у записей, построек, снимков и мест на карте."
          />
        )}
      </div>
    </>
  );
}
