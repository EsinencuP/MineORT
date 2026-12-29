import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  inviteBuildAuthorAction,
  removeBuildAction,
  removeBuildImageAction,
  saveBuildAction,
} from "@/app/actions/builds";
import { BuildFields } from "@/components/builds/build-fields";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { Page, PageHead } from "@/components/ui/page";
import { Tabs } from "@/components/ui/tabs";
import { requireFlag } from "@/lib/flags";
import { myActiveProjects } from "@/lib/projects/store";
import { safely } from "@/lib/safe";
import { getBuild, myMarkers } from "@/lib/social/builds";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Изменить постройку" };

export default async function EditBuildPage({
  params,
  searchParams,
}: PageProps<"/social/builds/[id]/edit">) {
  await requireFlag("ff_community_builds");
  const [{ id }, sp, viewer] = await Promise.all([
    params,
    searchParams,
    getViewer(),
  ]);
  const build = await getBuild(viewer, id);
  if (!build?.mine) notFound();
  const [markers, projects] = await Promise.all([
    safely("own markers", () => myMarkers(viewer.userId!), []),
    safely("own projects", () => myActiveProjects(viewer.userId!, 20), []),
  ]);
  const hidden = <input type="hidden" name="build_id" value={id} />;
  return (
    <Page
      narrow
      up={{ label: build.title, href: `/social/builds/${id}` }}
      feedback={sp}
      okTexts={{
        image_removed: "Снимок убран.",
        invited: "Приглашение отправлено. Ник появится после согласия.",
      }}
    >
      <PageHead title="Изменить постройку" />
      <Tabs
        label="Что изменить"
        tabs={[
          {
            id: "about",
            label: "О постройке",
            content: (
              <Card>
                <form action={saveBuildAction} className="flex flex-col gap-4">
                  {hidden}
                  <BuildFields
                    value={build}
                    markers={markers}
                    projects={projects}
                  />
                  <PendingButton
                    className="self-start"
                    pendingText="Сохраняем…"
                  >
                    Сохранить
                  </PendingButton>
                </form>
              </Card>
            ),
          },
          ...(build.images.length > 0
            ? [
                {
                  id: "shots",
                  label: "Снимки",
                  count: build.images.length,
                  content: (
                    <Card>
                      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {build.images.map((image, n) => (
                          <li key={image.id}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={`/api/media/${image.id}?size=thumb`}
                              alt={`Кадр ${n + 1}`}
                              className="rounded-btn aspect-[4/3] w-full object-cover"
                            />
                            <form action={removeBuildImageAction}>
                              {hidden}
                              <input
                                type="hidden"
                                name="media_id"
                                value={image.id}
                              />
                              <PendingButton
                                variant="ghost"
                                className="text-danger px-3 text-sm"
                                pendingText="…"
                              >
                                Убрать
                              </PendingButton>
                            </form>
                          </li>
                        ))}
                      </ul>
                    </Card>
                  ),
                },
              ]
            : []),
          {
            id: "authors",
            label: "Соавторы",
            content: (
              <Card>
                <form
                  action={inviteBuildAuthorAction}
                  className="flex flex-wrap items-end gap-3"
                >
                  {hidden}
                  <Field
                    label="Ник в Minecraft"
                    name="nick"
                    required
                    minLength={3}
                    maxLength={16}
                  />
                  <PendingButton variant="secondary" pendingText="…">
                    Пригласить
                  </PendingButton>
                </form>
                {build.waiting.length > 0 && (
                  <p className="text-ink-muted mt-3 text-sm">
                    Ждём согласия: {build.waiting.join(", ")}
                  </p>
                )}
              </Card>
            ),
          },
          {
            id: "remove",
            label: "Удалить",
            content: (
              <Card>
                <form
                  action={removeBuildAction}
                  className="flex flex-col items-start gap-3"
                >
                  {hidden}
                  <p>
                    Страница исчезнет сразу, снимки удалятся через 30 дней.
                    Метка на карте останется.
                  </p>
                  <PendingButton variant="danger" pendingText="Удаляем…">
                    Удалить постройку
                  </PendingButton>
                </form>
              </Card>
            ),
          },
        ]}
      />
    </Page>
  );
}
