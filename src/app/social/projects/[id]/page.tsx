import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ProjectView } from "@/components/projects/project-view";
import { AboutPosts } from "@/components/social/about-posts";
import { Thread } from "@/components/social/thread";
import { Page } from "@/components/ui/page";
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
    <Page
      up={{ label: "Проекты", href: "/social/projects" }}
      from={
        listBack
          ? {
              href: listBack,
              label: listBack.startsWith("/map") ? "К карте" : "К проектам",
            }
          : undefined
      }
      feedback={sp}
      okTexts={OK_TEXTS}
    >
      <ProjectView
        project={p}
        work={work}
        viewer={{ signedIn: !!viewer.userId, canPublish: viewer.canPublish }}
        back={here}
        following={canFollow ? following : undefined}
        canClose={!p.isAuthor && viewer.canModerate && p.status !== "cancelled"}
        posts={
          p.status !== "cancelled" && (
            <AboutPosts
              viewer={viewer}
              about={{ type: "project", id }}
              path={`/social/projects/${id}`}
            />
          )
        }
        comments={
          p.status !== "cancelled" &&
          discussionsEnabled() && (
            <Thread
              viewer={viewer}
              type="project"
              id={id}
              back={here}
              focus={typeof sp.focus === "string" ? sp.focus : undefined}
            />
          )
        }
      />
    </Page>
  );
}
