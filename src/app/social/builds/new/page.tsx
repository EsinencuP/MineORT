import type { Metadata } from "next";
import { saveBuildAction } from "@/app/actions/builds";
import { BuildFields } from "@/components/builds/build-fields";
import { PendingButton } from "@/components/social/pending-button";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Page, PageHead } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/states";
import { requireUser } from "@/lib/auth/guards";
import { requireFlag } from "@/lib/flags";
import { myActiveProjects } from "@/lib/projects/store";
import { safely } from "@/lib/safe";
import { myMarkers } from "@/lib/social/builds";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Новая постройка" };

export default async function NewBuildPage({
  searchParams,
}: PageProps<"/social/builds/new">) {
  await requireFlag("ff_community_builds");
  await requireUser("/social/builds/new");
  const [sp, viewer] = await Promise.all([searchParams, getViewer()]);
  const [markers, projects] = viewer.canPublish
    ? await Promise.all([
        safely("own markers", () => myMarkers(viewer.userId!), []),
        safely("own projects", () => myActiveProjects(viewer.userId!, 20), []),
      ])
    : [[], []];
  return (
    <Page
      narrow
      up={{ label: "Постройки", href: "/social/builds" }}
      feedback={{ error: sp.error }}
    >
      <PageHead title="Новая постройка" />
      {viewer.canPublish ? (
        <Card>
          <form action={saveBuildAction} className="flex flex-col gap-4">
            <BuildFields
              markers={markers}
              projects={projects}
              marker={typeof sp.marker === "string" ? sp.marker : undefined}
            />
            <PendingButton className="self-start" pendingText="Публикуем…">
              Опубликовать
            </PendingButton>
          </form>
        </Card>
      ) : (
        <EmptyState
          title="Постройки показывают участники сервера"
          action={
            <ButtonLink href="/onboarding/minecraft">
              Получить доступ
            </ButtonLink>
          }
        />
      )}
    </Page>
  );
}
