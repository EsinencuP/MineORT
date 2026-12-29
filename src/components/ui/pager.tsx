import Link from "next/link";
import { buttonClass } from "./button-styles";
import { Icon } from "./icon";

/** The ends of a list that comes in pages. */
export function Pager({
  newer,
  older,
  labels = ["Новее", "Раньше"],
}: {
  newer?: string | null | false;
  older?: string | null | false;
  labels?: [string, string];
}) {
  if (!newer && !older) return null;
  return (
    <nav aria-label="Страницы" className="mt-6 flex justify-between gap-3">
      {newer ? (
        <Link href={newer} className={buttonClass("secondary")}>
          <Icon name="chevron-left" />
          {labels[0]}
        </Link>
      ) : (
        <span />
      )}
      {older && (
        <Link href={older} className={buttonClass("secondary")}>
          {labels[1]}
          <Icon name="chevron-right" />
        </Link>
      )}
    </nav>
  );
}
