import { notFound } from "next/navigation";
import { CollectionView } from "@/components/map/collections";
import { Page } from "@/components/ui/page";
import { getCollection } from "@/lib/map/collections";
import { getMarkersForCollection, getMarkerViewer } from "@/lib/map/markers";
import { authorsOf } from "@/lib/social/authors";

export const metadata = { title: "Подборка мест" };

export default async function CollectionPage({
  params,
  searchParams,
}: PageProps<"/map/collections/[id]">) {
  const [{ id }, viewer, feedback] = await Promise.all([
    params,
    getMarkerViewer(),
    searchParams,
  ]);
  const collection = await getCollection(viewer.userId, id);
  if (!collection) notFound();
  const [places, authors] = await Promise.all([
    getMarkersForCollection(viewer, collection.marker_ids),
    authorsOf([collection.author_id]),
  ]);
  const author = authors.get(collection.author_id)?.name ?? "Игрок";
  const mine = collection.author_id === viewer.userId;
  return (
    <Page
      crumbs={[
        { label: "Карта", href: "/map" },
        { label: "Подборки мест", href: "/map/collections" },
        { label: collection.title },
      ]}
      feedback={feedback}
      okTexts={{ saved: "Подборка сохранена." }}
    >
      <CollectionView
        collection={{ ...collection, places: places.length, author }}
        author={author}
        places={places}
        mine={mine}
        canDelete={mine || viewer.moderator}
        url={`${process.env.APP_URL?.replace(/\/$/, "") ?? ""}/map/collections/${id}`}
      />
    </Page>
  );
}
