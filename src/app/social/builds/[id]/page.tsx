import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BuildView } from "@/components/builds/build-view";
import { AboutPosts } from "@/components/social/about-posts";
import { Thread } from "@/components/social/thread";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Notice } from "@/components/ui/notice";
import { discussionsEnabled } from "@/lib/community/discussions";
import { requireFlag } from "@/lib/flags";
import { safeBack, withBack } from "@/lib/nav/back";
import { getBuild } from "@/lib/social/builds";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";

// The metadata and the page need the same build: read it once per request.
const load = cache(async (id: string) => getBuild(await getViewer(), id));

export async function generateMetadata({
  params,
}: PageProps<"/social/builds/[id]">): Promise<Metadata> {
  const build = await load((await params).id).catch(() => null);
  return { title: build?.title ?? "Постройка" };
}

export default async function BuildPage({
  params,
  searchParams,
}: PageProps<"/social/builds/[id]">) {
  await requireFlag("ff_community_builds");
  const [{ id }, sp, viewer] = await Promise.all([
    params,
    searchParams,
    getViewer(),
  ]);
  const build = await load(id);
  if (!build) notFound();
  const listBack = safeBack(sp.back, ["/social/builds", "/players", "/map"]);
  const here = withBack(`/social/builds/${id}`, listBack);
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <Breadcrumbs
        items={[
          { label: "Постройки", href: "/social/builds" },
          { label: build.title },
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
        <Notice
          error={sp.error}
          ok={sp.ok}
          okTexts={{
            created: "Постройка опубликована.",
            saved: "Изменения сохранены.",
            accepted: "Теперь вы в списке авторов.",
            declined: "Вас нет в списке авторов.",
            liked: "Отметка сохранена.",
            reported: "Жалоба отправлена модераторам.",
            comment_deleted: "Комментарий удалён.",
          }}
        />
      </div>
      <BuildView
        build={build}
        viewer={{
          signedIn: !!viewer.userId,
          canAct: viewer.cls !== "guest" && viewer.cls !== "restricted",
          canModerate: viewer.canModerate,
        }}
        bookmarks={discussionsEnabled()}
        back={here}
        comments={
          !build.hidden && (
            <>
              <AboutPosts
                viewer={viewer}
                about={{ type: "build", id }}
                path={`/social/builds/${id}`}
              />
              <Thread
                viewer={viewer}
                type="build"
                id={id}
                back={here}
                focus={typeof sp.focus === "string" ? sp.focus : undefined}
              />
            </>
          )
        }
      />
    </div>
  );
}
