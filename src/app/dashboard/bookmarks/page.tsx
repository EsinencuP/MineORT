import { notFound, redirect } from "next/navigation";
import {
  BookmarksView,
  type Bookmark,
} from "@/components/community/bookmarks-view";
import { Page } from "@/components/ui/page";
import { discussionsEnabled } from "@/lib/community/discussions";
import { isEnabled } from "@/lib/flags";
import { getMarker, getMarkerViewer } from "@/lib/map/markers";
import { buildsEnabled, getBuild } from "@/lib/social/builds";
import { getGalleryItem } from "@/lib/social/gallery";
import { getFeedPost } from "@/lib/social/store";
import { getViewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";

export const metadata = { title: "Закладки" };

export default async function BookmarksPage({
  searchParams,
}: PageProps<"/dashboard/bookmarks">) {
  if (!discussionsEnabled()) notFound();
  const viewer = await getViewer();
  if (!viewer.userId) redirect("/login?return_to=%2Fdashboard%2Fbookmarks");
  const { data, error } = await db()
    .from("community_bookmarks")
    .select("target_type, target_id")
    .eq("user_id", viewer.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`bookmarks: ${error.message}`);
  const mapViewer = isEnabled("ff_p1c_atlas") ? getMarkerViewer() : null;
  const items: Bookmark[] = await Promise.all(
    data.map(async (row) => {
      const id = row.target_id as string;
      const type = row.target_type as Bookmark["type"];
      if (type === "post") {
        const post = await getFeedPost(viewer, id);
        return {
          id,
          type,
          title: post?.body.slice(0, 160) ?? null,
          href: `/social/post/${id}`,
        };
      }
      if (type === "media") {
        const media = await getGalleryItem(viewer, id);
        return {
          id,
          type,
          title: media ? media.item.caption || "Скриншот" : null,
          href: `/social/gallery/${id}`,
        };
      }
      if (type === "build") {
        const build = buildsEnabled() ? await getBuild(viewer, id) : null;
        return {
          id,
          type,
          title: build?.title ?? null,
          href: `/social/builds/${id}`,
        };
      }
      const marker = mapViewer ? await getMarker(await mapViewer, id) : null;
      return { id, type, title: marker?.name ?? null, href: `/map?m=${id}` };
    }),
  );
  return (
    <Page
      narrow
      crumbs={[
        { label: "Личный кабинет", href: "/dashboard" },
        { label: "Закладки" },
      ]}
      feedback={await searchParams}
    >
      <BookmarksView items={items} />
    </Page>
  );
}
