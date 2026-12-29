import { notFound } from "next/navigation";
import { CollectionForm } from "@/components/map/collections";
import { Page, PageTitle } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/guards";
import { getCollection, placeOptions } from "@/lib/map/collections";
import { getMarkerViewer } from "@/lib/map/markers";

export const metadata = { title: "Изменить подборку" };

export default async function EditCollectionPage({
  params,
  searchParams,
}: PageProps<"/map/collections/[id]/edit">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  await requireUser(`/map/collections/${id}/edit`);
  const viewer = await getMarkerViewer();
  const collection = await getCollection(viewer.userId, id);
  if (!collection || collection.author_id !== viewer.userId) notFound();
  return (
    <Page
      narrow
      crumbs={[
        { label: "Подборки мест", href: "/map/collections" },
        { label: collection.title, href: `/map/collections/${id}` },
        { label: "Изменить" },
      ]}
      feedback={sp}
    >
      <PageTitle>Изменить подборку</PageTitle>
      <div className="mt-4">
        <CollectionForm
          value={collection}
          options={await placeOptions(viewer)}
          places={collection.marker_ids}
        />
      </div>
    </Page>
  );
}
