import { notFound } from "next/navigation";
import { PostCard } from "@/components/social/post-card";
import { Thread } from "@/components/social/thread";
import { Page } from "@/components/ui/page";
import { discussionsEnabled } from "@/lib/community/discussions";
import { safely } from "@/lib/safe";
import { linkCard } from "@/lib/social/linked";
import { getFeedPost } from "@/lib/social/store";
import { getViewer } from "@/lib/social/viewer";

export const metadata = {
  title: "Публикация MineOrt",
  description: "Откройте публикацию на MineOrt.",
};

export default async function PostPage({
  params,
  searchParams,
}: PageProps<"/social/post/[id]">) {
  if (!discussionsEnabled()) notFound();
  const [{ id }, sp, viewer] = await Promise.all([
    params,
    searchParams,
    getViewer(),
  ]);
  const post = await getFeedPost(viewer, id);
  if (!post) notFound();
  const here = `/social/post/${id}`;
  return (
    <Page
      narrow
      crumbs={[{ label: "Лента", href: "/social" }, { label: "Публикация" }]}
      feedback={sp}
      okTexts={{
        edited: "Изменения сохранены.",
        reported: "Жалоба отправлена модераторам.",
        comment_deleted: "Комментарий удалён.",
      }}
    >
      <h1 className="sr-only">Публикация игрока {post.author.name}</h1>
      <div className="flex flex-col gap-6">
        <PostCard
          post={post}
          viewer={viewer}
          back={here}
          advanced
          about={await safely(
            "post link",
            () => linkCard(viewer, post.linked),
            null,
          )}
        />
        <Thread
          viewer={viewer}
          type="post"
          id={id}
          back={here}
          focus={typeof sp.focus === "string" ? sp.focus : undefined}
        />
      </div>
    </Page>
  );
}
