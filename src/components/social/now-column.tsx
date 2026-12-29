import Link from "next/link";
import type { NowTile } from "@/lib/social/now";
import { tagHref } from "@/lib/social/rich-text";
import { LocalTime } from "./local-time";

/** "Now in the world" beside the feed; on a narrow screen a row above it that scrolls sideways. */
export function NowColumn({
  tiles,
  tags,
  tag,
}: {
  tiles: NowTile[];
  tags: string[];
  /** The tag the feed shows. */
  tag: string | null;
}) {
  if (!tiles.length && !tags.length) return null;
  return (
    <aside
      aria-label="Сейчас в мире"
      className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-6 xl:self-start"
    >
      {tiles.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg max-xl:sr-only">Сейчас в мире</h2>
          <ul className="xl:border-line xl:divide-line xl:bg-surface xl:rounded-card flex gap-2 max-xl:-mx-4 max-xl:[scrollbar-width:none] max-xl:overflow-x-auto max-xl:px-4 max-xl:pb-1 sm:max-xl:-mx-8 sm:max-xl:px-8 xl:flex-col xl:gap-0 xl:divide-y xl:border">
            {tiles.map((tile) => (
              <li key={tile.href} className="max-xl:w-58 max-xl:shrink-0">
                <Link
                  href={tile.href}
                  className="max-xl:border-line max-xl:bg-surface hover:bg-well max-xl:rounded-btn flex h-full min-h-14 items-center gap-3 px-3 py-2.5 max-xl:border"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/map/ui/markers/${tile.icon}.png`}
                    alt=""
                    width={28}
                    height={28}
                    className="pixelated shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="text-ink-muted block text-xs">
                      {tile.kind}
                    </span>
                    <b className="line-clamp-2 leading-snug font-semibold break-words">
                      {tile.title}
                    </b>
                    {(tile.at || tile.note) && (
                      <span className="text-ink-muted block text-xs">
                        {tile.at && <LocalTime iso={tile.at} short />}
                        {tile.at && tile.note && ", "}
                        {tile.note}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tags.length > 0 && (
        <nav aria-label="Теги" className="flex flex-wrap gap-2">
          {tags.map((t) => (
            <Link
              key={t}
              href={tagHref(t)}
              aria-current={t === tag ? "page" : undefined}
              className="border-line bg-surface hover:border-brand-500 rounded-chip aria-[current=page]:border-brand-500 aria-[current=page]:bg-well inline-flex min-h-9 items-center border px-3 text-sm"
            >
              #{t}
            </Link>
          ))}
        </nav>
      )}
    </aside>
  );
}
