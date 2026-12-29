import Link from "next/link";
import { withBack } from "@/lib/nav/back";
import type { GalleryItem } from "@/lib/social/gallery";

/** One thumbnail in the gallery grid; the whole card opens the viewer. */
export function GalleryCard({
  item,
  back,
}: {
  item: GalleryItem;
  /** The list address (filters, page) this card is shown on, so the viewer can return to it. */
  back?: string;
}) {
  return (
    <Link
      href={withBack(`/social/gallery/${item.id}`, back)}
      className="group block"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/media/${item.id}?size=thumb`}
        alt={item.caption || `Снимок игрока ${item.owner}`}
        width={item.width}
        height={item.height}
        loading="lazy"
        className="bg-well rounded-card mb-2 aspect-[4/3] w-full object-cover"
      />
      {item.caption && (
        <b className="line-clamp-2 leading-snug font-semibold break-words underline-offset-4 group-hover:underline">
          {item.caption}
        </b>
      )}
      <span className="text-ink-muted block truncate text-sm">
        {item.owner}
      </span>
    </Link>
  );
}
