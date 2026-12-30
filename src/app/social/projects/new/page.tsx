import type { Metadata } from "next";
import { createProjectAction } from "@/app/actions/projects";
import { NewPlanTabs } from "@/components/plans/new-plan-tabs";
import { NeedsInput } from "@/components/projects/needs-input";
import { ProjectFields } from "@/components/projects/project-fields";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import { KeepForm } from "@/components/ui/keep-form";
import { Page, PageHead } from "@/components/ui/page";
import { EmptyState } from "@/components/ui/states";
import { ButtonLink } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/guards";
import { isEnabled, requireFlag } from "@/lib/flags";
import { safely } from "@/lib/safe";
import { listMyGallery } from "@/lib/social/gallery";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Новый план" };

export default async function NewProjectPage({
  searchParams,
}: PageProps<"/social/projects/new">) {
  await requireFlag("ff_p1a");
  await requireUser("/social/projects/new");
  const sp = await searchParams;
  const viewer = await getViewer();
  const gallery = viewer.canPublish
    ? await safely("covers", () => listMyGallery(viewer.userId!), [])
    : [];
  const covers = gallery
    .filter((g) => g.visibility === "public" && !g.hidden)
    .map((g) => ({ id: g.id, caption: g.caption }));

  return (
    <Page
      narrow
      up={{ label: "Планы", href: "/social/calendar" }}
      feedback={{ error: sp.error }}
    >
      <PageHead title="Новый план" />
      {isEnabled("ff_p1b_social") && <NewPlanTabs current="project" />}
      {viewer.canPublish ? (
        <Card>
          <KeepForm
            action={createProjectAction}
            className="flex flex-col gap-4"
          >
            <ProjectFields
              title={typeof sp.title === "string" ? sp.title : ""}
              covers={covers}
              map={isEnabled("ff_p1c_atlas")}
            />
            <NeedsInput />
            <PendingButton className="self-start" pendingText="Создаём…">
              Создать проект
            </PendingButton>
          </KeepForm>
        </Card>
      ) : (
        <EmptyState
          title="Планы создают участники сервера"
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
