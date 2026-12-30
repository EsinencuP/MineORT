import Link from "next/link";
import {
  ACHIEVEMENTS,
  inkOf,
  isFeat,
  type AchievementCode,
  type NameLook,
} from "@/lib/community/achievements";

/** The tag of an achievement next to a name. A heavy one has its own colour. */
export function Tag({ code }: { code: AchievementCode }) {
  return (
    <span
      style={isFeat(code) ? { color: inkOf(code) } : undefined}
      className="inline-block rounded-md border border-current/45 px-1.5 text-sm leading-6 font-semibold whitespace-nowrap"
    >
      {ACHIEVEMENTS[code].wear}
    </span>
  );
}

/** A player's name with the colour and the tag the player has chosen. */
export function PlayerName({
  name,
  look,
  href,
  className = "",
}: {
  name: string;
  look?: NameLook | null;
  href?: string;
  className?: string;
}) {
  const style = look?.color ? { color: inkOf(look.color) } : undefined;
  return (
    <span
      className={`inline-flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 ${className}`}
    >
      {href ? (
        <Link
          href={href}
          style={style}
          className="wrap-anywhere underline-offset-4 hover:underline"
        >
          {name}
        </Link>
      ) : (
        <span style={style} className="wrap-anywhere">
          {name}
        </span>
      )}
      {look?.title && <Tag code={look.title} />}
    </span>
  );
}
