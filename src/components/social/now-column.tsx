import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import type { NowTile } from "@/lib/social/now";
import { plural } from "@/lib/site/plural";
import { tagHref } from "@/lib/social/rich-text";
import { LocalTime } from "./local-time";

const line = (tile: NowTile) => (
  <>
    {tile.at && <LocalTime iso={tile.at} short />}
    {tile.at && tile.note && ", "}
    {tile.note}
  </>
);

/** What goes on in the world: a list beside the feed, a row of short links over it on a phone. */
export function NowColumn({
  tiles,
  chronicle = false,
}: {
  tiles: NowTile[];
  /** The way to everything that has happened. */
  chronicle?: boolean;
}) {
  if (!tiles.length && !chronicle) return null;
  return (
    <section aria-labelledby="now" className="now-card min-w-0">
      <h2 id="now" className="now-title text-lg">
        Сейчас в мире
      </h2>
      <ul className="now-tiles">
        {tiles.map((tile) => (
          <li key={tile.href}>
            <Link
              href={tile.href}
              className="hover:bg-well flex h-full min-h-11 items-center gap-2 px-3 @3xl/feed:min-h-14 @3xl/feed:gap-3 @3xl/feed:py-2.5"
            >
              <Icon name={tile.icon} size={24} className="text-brand-700" />
              <span className="min-w-0">
                <b className="line-clamp-1 leading-snug font-semibold break-words @3xl/feed:line-clamp-2">
                  {tile.title}
                </b>
                <span className="text-ink-muted hidden text-sm @3xl/feed:block">
                  {tile.kind}
                  {(tile.at || tile.note) && <>, {line(tile)}</>}
                </span>
              </span>
            </Link>
          </li>
        ))}
        {chronicle && (
          <li>
            <Link
              href="/social/chronicle"
              className="hover:bg-well flex h-full min-h-11 items-center gap-2 px-3 font-semibold @3xl/feed:gap-3"
            >
              <Icon name="hourglass" size={24} className="text-brand-700" />
              Хроника мира
            </Link>
          </li>
        )}
      </ul>
    </section>
  );
}

/** What people write about; each tag leads to its posts. */
export function TagList({
  tags,
  tag,
}: {
  tags: { tag: string; posts: number }[];
  /** The tag the feed shows. */
  tag: string | null;
}) {
  if (!tags.length) return null;
  return (
    <nav aria-label="Теги" className="tag-list">
      <h2 className="now-title text-lg">О чём пишут</h2>
      {tags.map((t) => (
        <Link
          key={t.tag}
          href={tagHref(t.tag)}
          aria-current={t.tag === tag ? "page" : undefined}
          className="tag"
        >
          <span className="min-w-0 truncate font-semibold">#{t.tag}</span>
          <span className="text-ink-muted text-sm tabular-nums">
            {plural(t.posts, "запись", "записи", "записей")}
          </span>
        </Link>
      ))}
    </nav>
  );
}
