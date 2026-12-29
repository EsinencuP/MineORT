import Link from "next/link";
import { Icon } from "./icon";

export type Way = { href: string; label: string };

/** The way back from a page that the menu does not have: a post, an event, a form. */
export function BackLink({
  to,
  from,
}: {
  /** The list or the page above this one. */
  to: Way;
  /** Where the visitor really came from: the same list with its filters, the map. */
  from?: Way | null;
}) {
  const way = from ?? to;
  return (
    <Link
      href={way.href}
      className="text-ink-muted hover:text-ink -ml-1 inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold"
    >
      <Icon name="chevron-left" />
      {way.label}
    </Link>
  );
}
