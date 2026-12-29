import { notFound } from "next/navigation";
import { ErrorState } from "@/components/ui/states";
import { safely } from "@/lib/safe";
import { CollectionList } from "@/components/map/collections";
import { ButtonLink } from "@/components/ui/button";
import { Page, PageHead } from "@/components/ui/page";
import { collectionsEnabled, listCollections } from "@/lib/map/collections";
import { getMarkerViewer } from "@/lib/map/markers";
import { authorsOf } from "@/lib/social/authors";

export const metadata = { title: "Подборки мест" };

export default async function CollectionsPage({
  searchParams,
}: PageProps<"/map/collections">) {
  if (!collectionsEnabled()) notFound();
  const [viewer, feedback] = await Promise.all([
    getMarkerViewer(),
    searchParams,
  ]);
  const items = await safely(
    "collections",
    async () => {
      const found = await listCollections(viewer.userId);
      const authors = await authorsOf([
        ...new Set(found.map((c) => c.author_id)),
      ]);
      return found.map((c) => ({
        ...c,
        places: c.marker_ids.length,
        author: authors.get(c.author_id)?.name ?? "Игрок",
      }));
    },
    null,
  );
  return (
    <Page feedback={feedback} okTexts={{ deleted: "Подборка удалена." }}>
      <PageHead
        title="Подборки мест"
        action={
          (viewer.member || viewer.staff) && (
            <ButtonLink href="/map/collections/new">Новая подборка</ButtonLink>
          )
        }
      />
      {items ? (
        <CollectionList items={items} />
      ) : (
        <ErrorState description="Не удалось прочитать подборки. Попробуйте позже." />
      )}
    </Page>
  );
}
