import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  addNeedAction,
  cancelProjectAction,
  removeNeedAction,
  setProjectStatusAction,
  setRouteAction,
  stageAction,
  updateNeedAction,
  updateProjectAction,
} from "@/app/actions/projects";
import { ProjectFields } from "@/components/projects/project-fields";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { KeepForm } from "@/components/ui/keep-form";
import { Page, PageHead } from "@/components/ui/page";
import { Tabs } from "@/components/ui/tabs";
import { isEnabled, requireFlag } from "@/lib/flags";
import { getProject, MAX_NEEDS, STATUS_LABEL } from "@/lib/projects/store";
import {
  getProjectWork,
  MAX_STAGES,
  STAGE_STATUS,
  type Stage,
} from "@/lib/projects/work";
import { safely } from "@/lib/safe";
import { myMarkers } from "@/lib/social/builds";
import { listMyGallery } from "@/lib/social/gallery";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Настроить проект" };

const label = "flex flex-col gap-1.5 font-medium";
const field = "field min-h-11 w-full font-normal";
const OK_TEXTS = {
  saved: "Проект сохранён.",
  status: "Статус изменён.",
  need_added: "Потребность добавлена.",
  need_saved: "Прогресс сохранён.",
  need_removed: "Потребность удалена.",
  stages: "Этапы сохранены.",
  route: "Трасса сохранена.",
};

type Marker = { id: string; name: string };

/** A chosen marker that is not among the player's own stays in the list. */
const withCurrent = (markers: Marker[], current: Marker | null | undefined) =>
  current && !markers.some((m) => m.id === current.id)
    ? [current, ...markers]
    : markers;

function StageForm({
  stage: s,
  first,
  markers,
  hidden,
}: {
  stage?: Stage;
  first?: boolean;
  markers: Marker[];
  hidden: React.ReactNode;
}) {
  return (
    <form
      action={stageAction}
      className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_1fr]"
    >
      {hidden}
      <input type="hidden" name="stage_id" value={s?.id ?? ""} />
      <label className={label}>
        Этап
        <input
          name="title"
          required
          maxLength={80}
          defaultValue={s?.title}
          className={field}
        />
      </label>
      <label className={label}>
        Состояние
        <select
          name="status"
          defaultValue={s?.status ?? "todo"}
          className={field}
        >
          {Object.entries(STAGE_STATUS).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        Место на карте
        <select
          name="marker_id"
          defaultValue={s?.markerId ?? ""}
          className={field}
        >
          <option value="">Не указывать</option>
          {withCurrent(markers, s?.place).map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <label className={`${label} sm:col-span-3`}>
        Заметка, по желанию
        <input
          name="note"
          maxLength={200}
          defaultValue={s?.note}
          className={field}
        />
      </label>
      <div className="flex flex-wrap gap-2 sm:col-span-3">
        <PendingButton
          name="mode"
          value="save"
          variant={s ? "secondary" : "primary"}
          pendingText="…"
        >
          {s ? "Сохранить" : "Добавить этап"}
        </PendingButton>
        {s && !first && (
          <PendingButton
            name="mode"
            value="raise"
            variant="ghost"
            pendingText="…"
          >
            Поднять выше
          </PendingButton>
        )}
        {s && (
          <PendingButton
            name="mode"
            value="remove"
            variant="ghost"
            className="text-danger"
            pendingText="…"
          >
            Удалить
          </PendingButton>
        )}
      </div>
    </form>
  );
}

export default async function EditProjectPage({
  params,
  searchParams,
}: PageProps<"/social/projects/[id]/edit">) {
  await requireFlag("ff_p1a");
  const [{ id }, sp, viewer] = await Promise.all([
    params,
    searchParams,
    getViewer(),
  ]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const p = await getProject(viewer, id);
  if (!p?.canManage) notFound();
  const [work, gallery, markers] = await Promise.all([
    getProjectWork(viewer, p),
    safely("covers", () => listMyGallery(viewer.userId!), []),
    safely(
      "own markers",
      () => myMarkers(viewer.userId!, ["point", "path", "route"]),
      [],
    ),
  ]);
  const points = markers.filter((m) => m.kind === "point");
  const routes = withCurrent(
    markers.filter((m) => m.kind !== "point"),
    work.route?.place,
  );
  const here = `/social/projects/${id}/edit`;
  const hidden = (
    <>
      <input type="hidden" name="project_id" value={id} />
      <input type="hidden" name="return_to" value={here} />
    </>
  );
  return (
    <Page
      narrow
      up={{ label: p.title, href: `/social/projects/${id}` }}
      feedback={sp}
      okTexts={OK_TEXTS}
    >
      <PageHead title="Настроить проект" />
      <div className="mb-4">
        <form action={setProjectStatusAction} className="flex flex-wrap gap-2">
          {hidden}
          {(["recruiting", "in_progress", "done"] as const).map((s) => (
            <PendingButton
              key={s}
              name="status"
              value={s}
              variant={p.status === s ? "primary" : "secondary"}
              pendingText="…"
              disabled={p.status === s}
            >
              {STATUS_LABEL[s]}
            </PendingButton>
          ))}
        </form>
      </div>
      <Tabs
        label="Что настроить"
        tabs={[
          {
            id: "needs",
            label: "Что нужно",
            count: p.needs.length,
            content: (
              <Card aria-label="Что нужно">
                <p className="text-ink-muted">
                  Подтверждённый вклад участников прибавляется сам. Здесь число
                  можно поправить.
                </p>
                <ul>
                  {p.needs.map((n) => (
                    <li
                      key={n.id}
                      data-need-edit={n.id}
                      className="border-line flex flex-wrap items-end gap-2 border-b py-3"
                    >
                      <span className="min-w-40 flex-1 self-center font-medium break-words">
                        {n.title}
                        {n.done && (
                          <span className="text-ok text-sm font-normal">
                            {" "}
                            закрыто
                          </span>
                        )}
                      </span>
                      <form
                        action={updateNeedAction}
                        className="flex items-end gap-2"
                      >
                        {hidden}
                        <input type="hidden" name="need_id" value={n.id} />
                        {n.quantityNeeded ? (
                          <>
                            <label className={label}>
                              Собрано из {n.quantityNeeded}
                              <input
                                name="quantity_done"
                                type="number"
                                min={0}
                                max={100000}
                                defaultValue={n.quantityDone}
                                className={`${field} w-28!`}
                              />
                            </label>
                            <PendingButton variant="secondary" pendingText="…">
                              Сохранить
                            </PendingButton>
                          </>
                        ) : (
                          <PendingButton
                            variant="secondary"
                            name="mark"
                            value={n.done ? "undone" : "done"}
                            pendingText="…"
                          >
                            {n.done ? "Вернуть в работу" : "Отметить сделанным"}
                          </PendingButton>
                        )}
                      </form>
                      <form action={removeNeedAction}>
                        {hidden}
                        <input type="hidden" name="need_id" value={n.id} />
                        <PendingButton
                          variant="ghost"
                          className="text-danger px-3"
                          pendingText="…"
                        >
                          Удалить
                        </PendingButton>
                      </form>
                    </li>
                  ))}
                </ul>
                {p.needs.length < MAX_NEEDS && (
                  <form
                    action={addNeedAction}
                    className="mt-4 flex flex-wrap items-end gap-2"
                  >
                    {hidden}
                    <label className={`${label} min-w-40 flex-1`}>
                      Новая потребность
                      <input
                        name="title"
                        required
                        maxLength={80}
                        className={field}
                      />
                    </label>
                    <label className={label}>
                      Сколько
                      <input
                        name="quantity"
                        type="number"
                        min={1}
                        max={100000}
                        className={`${field} w-24!`}
                      />
                    </label>
                    <label className={label}>
                      Ед.
                      <input
                        name="unit"
                        maxLength={20}
                        className={`${field} w-20!`}
                      />
                    </label>
                    <PendingButton pendingText="…">Добавить</PendingButton>
                  </form>
                )}
              </Card>
            ),
          },
          {
            id: "stages",
            label: "Этапы",
            count: work.stages.length,
            content: (
              <Card aria-label="Этапы" className="py-2 sm:py-2">
                <ul className="divide-line divide-y">
                  {work.stages.map((s, n) => (
                    <li key={s.id}>
                      <Disclosure
                        label={`${n + 1}. ${s.title}, ${STAGE_STATUS[s.status].toLowerCase()}`}
                      >
                        <StageForm
                          stage={s}
                          first={n === 0}
                          markers={points}
                          hidden={hidden}
                        />
                      </Disclosure>
                    </li>
                  ))}
                  {work.stages.length < MAX_STAGES && (
                    <li>
                      <Disclosure
                        label="Добавить этап"
                        open={work.stages.length === 0}
                      >
                        <StageForm markers={points} hidden={hidden} />
                      </Disclosure>
                    </li>
                  )}
                </ul>
              </Card>
            ),
          },
          {
            id: "about",
            label: "Описание",
            content: (
              <Card aria-label="Описание и место">
                <KeepForm
                  action={updateProjectAction}
                  className="flex flex-col gap-4"
                >
                  {hidden}
                  <ProjectFields
                    value={p}
                    covers={gallery
                      .filter((g) => g.visibility === "public" && !g.hidden)
                      .map((g) => ({ id: g.id, caption: g.caption }))}
                    map={isEnabled("ff_p1c_atlas")}
                    idPrefix="e"
                  />
                  <PendingButton
                    className="self-start"
                    pendingText="Сохраняем…"
                  >
                    Сохранить проект
                  </PendingButton>
                </KeepForm>
              </Card>
            ),
          },
          ...(routes.length > 0 || p.routeMarkerId
            ? [
                {
                  id: "route",
                  label: "Трасса",
                  content: (
                    <Card aria-label="Трасса на карте">
                      <p className="text-ink-muted mb-3 text-sm">
                        Подойдёт ваш путь или маршрут из Atlas. Готовый участок
                        считается от начала трассы и рисуется красным.
                      </p>
                      <form
                        action={setRouteAction}
                        className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]"
                      >
                        {hidden}
                        <label className={label}>
                          Трасса
                          <select
                            name="marker_id"
                            defaultValue={p.routeMarkerId ?? ""}
                            className={field}
                          >
                            <option value="">Без трассы</option>
                            {routes.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className={label}>
                          Готово, %
                          <input
                            name="done"
                            type="number"
                            min={0}
                            max={100}
                            defaultValue={p.routeDone}
                            className={field}
                          />
                        </label>
                        <PendingButton variant="secondary" pendingText="…">
                          Сохранить
                        </PendingButton>
                      </form>
                    </Card>
                  ),
                },
              ]
            : []),
          {
            id: "close",
            label: "Закрыть",
            content: (
              <Card aria-label="Закрыть проект">
                <form
                  action={cancelProjectAction}
                  className="flex flex-col items-start gap-3"
                >
                  <input type="hidden" name="project_id" value={id} />
                  <input
                    type="hidden"
                    name="return_to"
                    value="/social/projects"
                  />
                  <p>
                    Проект исчезнет из списка, участники перестанут его видеть.
                  </p>
                  <label className={`${label} w-full`}>
                    Причина, по желанию
                    <input name="reason" maxLength={300} className={field} />
                  </label>
                  <PendingButton variant="danger" pendingText="Закрываем…">
                    Закрыть проект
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
