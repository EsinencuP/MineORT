import type { Metadata } from "next";
import Link from "next/link";
import { saveBuildAction } from "@/app/actions/builds";
import { BuildFields } from "@/components/builds/build-fields";
import { PendingButton } from "@/components/social/pending-button";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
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
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-8">
      <Breadcrumbs
        items={[
          { label: "Постройки", href: "/social/builds" },
          { label: "Новая постройка" },
        ]}
      />
      <h1 className="my-4 text-[clamp(1.5rem,4vw,2.1rem)] leading-tight">
        Новая постройка
      </h1>
      <div className="mb-4 empty:hidden">
        <Notice error={sp.error} />
      </div>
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
        <p>
          Постройки показывают участники сервера.{" "}
          <Link
            href="/onboarding/minecraft"
            className="font-semibold underline underline-offset-4"
          >
            Получить допуск
          </Link>
        </p>
      )}
    </div>
  );
}
