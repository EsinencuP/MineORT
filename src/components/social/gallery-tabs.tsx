import { TabLinks } from "@/components/ui/tab-links";
import { buildsEnabled } from "@/lib/social/builds";

/** Screenshots, builds and the own pictures are one block of the site. */
export function GalleryTabs({
  current,
  canPublish,
}: {
  current: "shots" | "builds" | "mine";
  canPublish: boolean;
}) {
  return (
    <TabLinks
      label="Раздел галереи"
      items={[
        {
          label: "Снимки",
          href: "/social/gallery",
          current: current === "shots",
        },
        ...(buildsEnabled()
          ? [
              {
                label: "Постройки",
                href: "/social/builds",
                current: current === "builds",
              },
            ]
          : []),
        ...(canPublish
          ? [
              {
                label: "Мои снимки",
                href: "/social/gallery?mine=1",
                current: current === "mine",
              },
            ]
          : []),
      ]}
    />
  );
}

/** "Автор: Alex ×": the list is narrowed to one player. */
export function AuthorFilter({
  author,
  clear,
}: {
  author: string;
  clear: string;
}) {
  if (!author) return null;
  return (
    <p className="mb-4 flex flex-wrap items-center gap-x-3">
      Только {author}
      <a
        href={clear}
        className="text-brand-700 inline-flex min-h-11 items-center font-semibold"
      >
        Показать всех
      </a>
    </p>
  );
}
