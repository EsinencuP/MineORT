import { notFound } from "next/navigation";
import { CollectionForm } from "@/components/map/collections";
import { Page, PageTitle } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/guards";
import { collectionsEnabled, placeOptions } from "@/lib/map/collections";
import { getMarkerViewer } from "@/lib/map/markers";

export const metadata = { title: "Новая подборка" };

export default async function NewCollectionPage({
  searchParams,
}: PageProps<"/map/collections/new">) {
  if (!collectionsEnabled()) notFound();
  await requireUser("/map/collections/new");
  const [viewer, sp] = await Promise.all([getMarkerViewer(), searchParams]);
  const allowed = viewer.member || viewer.staff;
  return (
    <Page
      narrow
      crumbs={[
        { label: "Подборки мест", href: "/map/collections" },
        { label: "Новая подборка" },
      ]}
      feedback={sp}
    >
      <PageTitle>Новая подборка</PageTitle>
      <div className="mt-4">
        {allowed ? (
          <CollectionForm
            options={await placeOptions(viewer)}
            places={typeof sp.marker === "string" ? [sp.marker] : []}
          />
        ) : (
          <p>Подборки собирают участники сервера.</p>
        )}
      </div>
    </Page>
  );
}
