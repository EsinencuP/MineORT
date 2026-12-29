import Link from "next/link";
import type { NowTile } from "@/lib/social/now";
import { tagHref } from "@/lib/social/rich-text";
import { LocalTime } from "./local-time";

/** Recent updates in the feed's side column or a scrollable strip on smaller screens. */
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
    <aside aria-label="Сейчас в мире" className="flex min-w-0 flex-col gap-4">
      {tiles.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg">Сейчас в мире</h2>
          <ul className="border-line divide-line bg-surface rounded-card flex gap-2 overflow-x-auto border @min-[46rem]/feed:flex-col @min-[46rem]/feed:gap-0 @min-[46rem]/feed:divide-y">
            {tiles.map((tile) => (
              <li
                key={tile.href}
                className="w-58 shrink-0 @min-[46rem]/feed:w-auto"
              >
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
