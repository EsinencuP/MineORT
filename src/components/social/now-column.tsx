import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import type { NowTile } from "@/lib/social/now";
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
export function NowColumn({ tiles }: { tiles: NowTile[] }) {
  if (!tiles.length) return null;
  return (
    <section aria-labelledby="now" className="min-w-0">
      <h2 id="now" className="now-title mb-2 text-lg">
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
      </ul>
    </section>
  );
}

export function TagList({
  tags,
  tag,
}: {
  tags: string[];
  /** The tag the feed shows. */
  tag: string | null;
}) {
  if (!tags.length) return null;
  return (
    <nav aria-label="Теги" className="flex flex-wrap gap-2">
      {tags.map((t) => (
        <Link
          key={t}
          href={tagHref(t)}
          aria-current={t === tag ? "page" : undefined}
          className="border-line bg-surface hover:border-brand-600 rounded-btn aria-[current=page]:border-brand-600 aria-[current=page]:bg-well inline-flex min-h-11 items-center border px-3"
        >
          #{t}
        </Link>
      ))}
    </nav>
  );
}
