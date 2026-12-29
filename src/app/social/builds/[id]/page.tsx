import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BuildView } from "@/components/builds/build-view";
import { AboutPosts } from "@/components/social/about-posts";
import { Thread } from "@/components/social/thread";
import { Page } from "@/components/ui/page";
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
    <Page
      up={{ label: "Постройки", href: "/social/builds" }}
      from={
        listBack
          ? {
              href: listBack,
              label: listBack.startsWith("/map")
                ? "К карте"
                : listBack.startsWith("/players")
                  ? "К игроку"
                  : "К постройкам",
            }
          : undefined
      }
      feedback={sp}
      okTexts={{
        created: "Постройка опубликована.",
        saved: "Изменения сохранены.",
        accepted: "Теперь вы в списке авторов.",
        declined: "Вас нет в списке авторов.",
        reported: "Жалоба отправлена модераторам.",
        comment_deleted: "Комментарий удалён.",
      }}
    >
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
              <Thread
                viewer={viewer}
                type="build"
                id={id}
                back={here}
                title="Комментарии"
                focus={typeof sp.focus === "string" ? sp.focus : undefined}
              />
              <AboutPosts
                viewer={viewer}
                about={{ type: "build", id }}
                path={`/social/builds/${id}`}
              />
            </>
          )
        }
      />
    </Page>
  );
}
