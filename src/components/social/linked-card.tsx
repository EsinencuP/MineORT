import Link from "next/link";
import { mapHref } from "@/components/map/mini-map";
import type { LinkCard } from "@/lib/social/linked";
import { LocalTime } from "./local-time";

/** What a post is about: the event, project, build or place, and the way to it on the map. */
export function LinkedCard({
  card,
  back,
  anchor = "",
}: {
  card: LinkCard;
  /** Where the map leads back to. */
  back: string;
  /** More of the address of the map, for the way back to the same post. */
  anchor?: string;
}) {
  const onMap = card.href.startsWith("/map?");
  return (
    <div className="border-line bg-well/60 rounded-btn flex flex-wrap items-center gap-x-3 gap-y-1 border px-3 py-2">
      <Link
        href={
          onMap
            ? `${card.href}&back=${encodeURIComponent(back)}${anchor}`
            : card.href
        }
        className="group flex min-h-11 min-w-0 flex-1 items-center gap-3"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/map/ui/markers/${card.icon}.png`}
          alt=""
          width={28}
          height={28}
          className="pixelated shrink-0"
        />
        <span className="min-w-0">
          <b className="block font-semibold break-words group-hover:underline">
            {card.title}
          </b>
          <span className="text-ink-muted block text-sm">
            {card.kind}
            {card.startsAt && (
              <>
                , <LocalTime iso={card.startsAt} short />
              </>
            )}
            {card.note && `, ${card.note.toLowerCase()}`}
          </span>
        </span>
      </Link>
      {card.markerId && (
        <Link
          href={`${mapHref(card.markerId, back)}${anchor}`}
          className="text-brand-700 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/map/ui/markers/compass.png"
            alt=""
            width={20}
            height={20}
            className="pixelated"
          />
          На карте
        </Link>
      )}
    </div>
  );
}
