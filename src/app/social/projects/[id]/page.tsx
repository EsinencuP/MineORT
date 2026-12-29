import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { cancelProjectAction } from "@/app/actions/projects";
import { ProjectView, projectField } from "@/components/projects/project-view";
import { PendingButton } from "@/components/social/pending-button";
import { AboutPosts } from "@/components/social/about-posts";
import { Thread } from "@/components/social/thread";
import { FollowControl } from "@/components/social/thread-controls";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { discussionsEnabled, isFollowing } from "@/lib/community/discussions";
import { requireFlag } from "@/lib/flags";
import { safeBack, withBack } from "@/lib/nav/back";
import { getProject } from "@/lib/projects/store";
import { getProjectWork } from "@/lib/projects/work";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OK_TEXTS = {
  created: "Проект создан. Теперь к нему можно присоединиться.",
  joined: "Вы участвуете в проекте. Организатор это видит.",
  left: "Вы вышли из проекта.",
  contributed: "Вклад записан.",
  confirmed: "Вклад подтверждён.",
  declined: "Вклад отклонён.",
  news_added: "Новость опубликована.",
  news_removed: "Новость удалена.",
  supporter_removed: "Участник убран из проекта.",
  comment_deleted: "Комментарий удалён.",
};

// The metadata and the page need the same project: read it once per request.
const loadProject = cache(async (id: string) =>
  getProject(await getViewer(), id),
);

export async function generateMetadata({
  params,
}: PageProps<"/social/projects/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!UUID.test(id)) return { title: "Проект" };
  const p = await loadProject(id).catch(() => null);
  return { title: p?.title ?? "Проект" };
}

export default async function ProjectPage({
  params,
  searchParams,
}: PageProps<"/social/projects/[id]">) {
  await requireFlag("ff_p1a");
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const [viewer, p] = await Promise.all([getViewer(), loadProject(id)]);
  if (!p) notFound();
  const listBack = safeBack(sp.back, ["/social/projects", "/map"]);
  const here = withBack(`/social/projects/${id}`, listBack);
  const canFollow =
    discussionsEnabled() &&
    !!viewer.userId &&
    viewer.cls !== "restricted" &&
    p.status !== "cancelled" &&
    !p.isAuthor;
  const [work, following] = await Promise.all([
    getProjectWork(viewer, p),
    canFollow ? isFollowing(viewer.userId!, "project", id) : false,
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <Breadcrumbs
        items={[
          { label: "Проекты", href: "/social/projects" },
          { label: p.title },
        ]}
        back={
          listBack
            ? {
                href: listBack,
                label: listBack.startsWith("/map")
                  ? "← К карте"
                  : "← К результатам",
              }
            : undefined
        }
      />
      <div className="mt-3 mb-4 empty:hidden">
        <Notice error={sp.error} ok={sp.ok} okTexts={OK_TEXTS} />
      </div>
      <ProjectView
        project={p}
        work={work}
        viewer={{ signedIn: !!viewer.userId, canPublish: viewer.canPublish }}
        back={here}
        extra={
          canFollow && (
            <FollowControl
              type="project"
              id={id}
              following={following}
              back={here}
            />
          )
        }
        comments={
          p.status !== "cancelled" && (
            <>
              <AboutPosts
                viewer={viewer}
                about={{ type: "project", id }}
                path={`/social/projects/${id}`}
              />
              <Thread
                viewer={viewer}
                type="project"
                id={id}
                back={here}
                focus={typeof sp.focus === "string" ? sp.focus : undefined}
              />
            </>
          )
        }
      />
      {!p.isAuthor && viewer.canModerate && p.status !== "cancelled" && (
        <Card className="mt-7">
          <h2 className="mb-3 text-lg">Модерация</h2>
          <form
            action={cancelProjectAction}
            className="flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="project_id" value={p.id} />
            <input type="hidden" name="return_to" value="/social/projects" />
            <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-sm font-medium">
              Причина закрытия
              <input name="reason" className={projectField} />
            </label>
            <PendingButton variant="danger" pendingText="…">
              Закрыть проект
            </PendingButton>
          </form>
        </Card>
      )}
    </div>
  );
}
