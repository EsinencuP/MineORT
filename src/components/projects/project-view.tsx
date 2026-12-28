import Link from "next/link";
import type { ReactNode } from "react";
import {
  addProjectUpdateAction,
  contributeAction,
  decideContributionAction,
  joinSupportAction,
  leaveSupportAction,
  removeProjectUpdateAction,
  removeSupporterAction,
} from "@/app/actions/projects";
import { mapHref, MiniMap, PlaceCard } from "@/components/map/mini-map";
import { CopyButton } from "@/components/portal/copy-button";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { LocalTime } from "@/components/social/local-time";
import { PendingButton } from "@/components/social/pending-button";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge, type BadgeTone } from "@/components/ui/status-badge";
import { DIM_NAMES } from "@/lib/map/dims";
import type {
  Need,
  ProjectDetail,
  ProjectStatus,
  Supporter,
} from "@/lib/projects/store";
import { STATUS_LABEL } from "@/lib/projects/store";
import type { ProjectWork, Stage } from "@/lib/projects/work";
import { amountText, STAGE_STATUS } from "@/lib/projects/work";
import { fullDate } from "@/lib/site/dates";

export const PROJECT_TONE: Record<ProjectStatus, BadgeTone> = {
  recruiting: "warn",
  in_progress: "info",
  done: "ok",
  cancelled: "neutral",
};
export const projectField =
  "bg-paper text-ink border-line min-h-11 w-full rounded-xl border px-3 py-2 text-base font-normal sm:text-sm";
const label = "flex flex-col gap-1.5 text-sm font-medium";
const summary =
  "rounded-btn hover:bg-well inline-flex min-h-11 cursor-pointer list-none items-center border border-(--btn-line) px-4 font-semibold text-(--btn-ink)";

export type ProjectViewProps = {
  project: ProjectDetail;
  work: ProjectWork;
  viewer: { signedIn: boolean; canPublish: boolean };
  back: string;
  /** Follow and moderation controls of the page. */
  extra?: ReactNode;
  comments?: ReactNode;
};

const collected = (n: Need) =>
  n.quantityNeeded
    ? `${amountText(n.quantityDone, "")} из ${amountText(n.quantityNeeded, n.unit)}`
    : n.done
      ? "Сделано"
      : "Нужно";

function Meter({ need: n }: { need: Need }) {
  const share = n.done
    ? 100
    : n.quantityNeeded
      ? Math.min(100, Math.round((n.quantityDone / n.quantityNeeded) * 100))
      : 0;
  return (
    <div
      role="progressbar"
      aria-label={`Собрано: ${n.title}`}
      aria-valuenow={share}
      aria-valuemin={0}
      aria-valuemax={100}
      className="bg-well h-2.5"
    >
      <div className="bg-brand-500 h-full" style={{ width: `${share}%` }} />
    </div>
  );
}

function Stages({ stages, back }: { stages: Stage[]; back: string }) {
  return (
    <ol>
      {stages.map((s, n) => (
        <li key={s.id} className="flex gap-3">
          <span aria-hidden="true" className="flex flex-col items-center">
            <span
              className={`mt-1.5 size-3.5 shrink-0 border-2 ${
                s.status === "done"
                  ? "border-brand-500 bg-brand-500"
                  : s.status === "now"
                    ? "border-brand-500"
                    : "border-line"
              }`}
            />
            {n < stages.length - 1 && (
              <span
                className={`mt-1.5 w-0.5 flex-1 ${s.status === "done" ? "bg-brand-500" : "bg-line"}`}
              />
            )}
          </span>
          <div className="min-w-0 pb-4">
            <p className="font-medium break-words">
              {s.place ? (
                <a
                  href={mapHref(s.place.id, back)}
                  className="underline underline-offset-4"
                >
                  {s.title}
                </a>
              ) : (
                s.title
              )}{" "}
              <span className="text-ink-muted text-sm font-normal">
                {STAGE_STATUS[s.status].toLowerCase()}
              </span>
            </p>
            {s.note && (
              <p className="text-ink-muted text-sm break-words">{s.note}</p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** One person of the project: what they have brought, else what they have promised. */
function Person({
  s,
  brought,
  children,
}: {
  s: Pick<Supporter, "name" | "nick" | "mine">;
  brought?: string;
  children?: ReactNode;
}) {
  return (
    <li className="flex items-center gap-2.5">
      <MinecraftAvatar nick={s.nick} size={32} />
      <div className="min-w-0 flex-1">
        <p className="font-medium break-words">
          {s.nick ? (
            <Link
              href={`/players/${s.nick}`}
              className="underline-offset-4 hover:underline"
            >
              {s.nick}
            </Link>
          ) : (
            s.name
          )}
          {s.mine && (
            <span className="text-ink-muted font-normal"> это вы</span>
          )}
        </p>
        {brought && (
          <p className="text-ink-muted text-sm break-words">{brought}</p>
        )}
      </div>
      {children}
    </li>
  );
}

const promise = (s: Supporter) =>
  [
    s.needTitle && `${s.needTitle}${s.quantity ? ` · ${s.quantity}` : ""}`,
    s.note,
  ]
    .filter(Boolean)
    .join(" · ");

/** Page of a project (approved screen A). Its route and stages are also in the cards of the Atlas map. */
export function ProjectView({
  project: p,
  work,
  viewer,
  back,
  extra,
  comments,
}: ProjectViewProps) {
  const open = p.status === "recruiting" || p.status === "in_progress";
  const ids = (
    <>
      <input type="hidden" name="project_id" value={p.id} />
      <input type="hidden" name="return_to" value={back} />
    </>
  );
  const canAct = viewer.canPublish && open;
  const pledged = p.needs.filter((n) => n.pledged > 0);
  const coords =
    p.x !== null && p.z !== null
      ? `${p.x} ${p.y ?? ""} ${p.z}`.replace(/\s+/g, " ")
      : null;
  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1 basis-80">
          <StatusBadge tone={PROJECT_TONE[p.status]}>
            {STATUS_LABEL[p.status]}
          </StatusBadge>
          <h1 className="mt-2 text-[clamp(1.5rem,4vw,2.1rem)] leading-tight break-words">
            {p.title}
          </h1>
          {p.status === "cancelled" && (
            <p className="text-danger mt-2">
              Проект закрыт{p.cancelReason ? `: ${p.cancelReason}` : ""}.
            </p>
          )}
          {p.description && (
            <p className="mt-2 max-w-[62ch] break-words whitespace-pre-line">
              {p.description}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {extra}
          {p.canManage ? (
            <ButtonLink href={`/social/projects/${p.id}/edit`}>
              Настроить проект
            </ButtonLink>
          ) : !viewer.signedIn ? (
            <ButtonLink href="/login">Войти и присоединиться</ButtonLink>
          ) : p.mySupport ? (
            <StatusBadge tone="ok">Вы участвуете</StatusBadge>
          ) : (
            canAct && (
              <form action={joinSupportAction}>
                {ids}
                <PendingButton pendingText="…">Присоединиться</PendingButton>
              </form>
            )
          )}
        </div>
      </header>
      {viewer.signedIn && !viewer.canPublish && open && (
        <p className="text-ink-muted">
          Присоединиться могут участники сервера.{" "}
          <Link
            href="/onboarding/minecraft"
            className="underline underline-offset-4"
          >
            Получить допуск
          </Link>
        </p>
      )}

      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-7">
          <Card className="flex flex-col gap-3 sm:p-5" id="needs">
            <h2 className="text-lg">Что нужно</h2>
            {p.needs.length === 0 ? (
              <p className="text-ink-muted">
                Организатор ещё не указал, что нужно.
              </p>
            ) : (
              <>
                <table className="w-full border-collapse text-left">
                  <thead className="text-ink-muted text-sm">
                    <tr className="border-line border-b">
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Название
                      </th>
                      <th scope="col" className="py-2 pr-3 font-medium">
                        Собрано
                      </th>
                      <th scope="col" className="w-1/4 sm:w-1/3">
                        <span className="sr-only">Ход</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.needs.map((n) => (
                      <tr
                        key={n.id}
                        data-need-id={n.id}
                        className="border-line border-b"
                      >
                        <td className="py-2.5 pr-3 break-words">{n.title}</td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          {collected(n)}
                        </td>
                        <td className="py-2.5">
                          <Meter need={n} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {pledged.length > 0 && (
                  <p className="text-ink-muted text-sm">
                    Обещано помощниками:{" "}
                    {pledged
                      .map((n) => `${n.title} ${amountText(n.pledged, n.unit)}`)
                      .join(", ")}
                    .
                  </p>
                )}
                <p className="text-ink-muted text-sm">
                  Количество указывают сами участники, организатор подтверждает.
                </p>
              </>
            )}
            {work.waiting.map((c) => (
              <div
                key={c.id}
                className="bg-well/60 rounded-btn flex flex-wrap items-end gap-3 px-4 py-3"
              >
                <p className="min-w-48 flex-1 break-words">
                  {c.mine ? "Ваш вклад ждёт подтверждения" : c.name}:{" "}
                  <strong>
                    {c.need} {amountText(c.quantity, c.unit)}
                  </strong>
                  {c.note && (
                    <span className="text-ink-muted block text-sm">
                      {c.note}
                    </span>
                  )}
                </p>
                {p.isAuthor && p.canManage && (
                  <form
                    action={decideContributionAction}
                    className="flex flex-wrap items-end gap-2"
                  >
                    {ids}
                    <input type="hidden" name="contribution_id" value={c.id} />
                    {c.quantity !== null && (
                      <input
                        name="quantity"
                        type="number"
                        min={1}
                        max={100000}
                        defaultValue={c.quantity}
                        aria-label={`Сколько принято: ${c.need}, ${c.name}`}
                        className={`${projectField} w-24!`}
                      />
                    )}
                    <PendingButton name="answer" value="yes" pendingText="…">
                      Подтвердить
                    </PendingButton>
                    <PendingButton
                      name="answer"
                      value="no"
                      variant="ghost"
                      pendingText="…"
                    >
                      Отклонить
                    </PendingButton>
                  </form>
                )}
              </div>
            ))}
            {canAct && p.needs.some((n) => !n.done) && (
              <details>
                <summary className={summary}>Отметить свой вклад</summary>
                <form
                  action={contributeAction}
                  className="mt-3 grid gap-3 sm:grid-cols-[2fr_1fr]"
                >
                  {ids}
                  <label className={label}>
                    Что вы принесли или сделали
                    <select name="need_id" required className={projectField}>
                      {p.needs
                        .filter((n) => !n.done)
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.title}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className={label}>
                    Сколько
                    <input
                      name="quantity"
                      type="number"
                      min={1}
                      max={100000}
                      className={projectField}
                    />
                  </label>
                  <label className={`${label} sm:col-span-2`}>
                    Заметка, по желанию
                    <input
                      name="note"
                      maxLength={200}
                      placeholder="Например: в сундуке у станции"
                      className={projectField}
                    />
                  </label>
                  <PendingButton
                    className="justify-self-start"
                    pendingText="Отправляем…"
                  >
                    {p.isAuthor ? "Записать" : "Отправить организатору"}
                  </PendingButton>
                </form>
              </details>
            )}
          </Card>

          {work.stages.length > 0 && (
            <section aria-labelledby="stages">
              <h2 id="stages" className="mb-3 text-lg">
                Этапы
              </h2>
              <Stages stages={work.stages} back={back} />
            </section>
          )}

          {(work.updates.length > 0 || p.canManage) && (
            <section aria-labelledby="news" className="flex flex-col gap-4">
              <h2 id="news" className="text-lg">
                Ход работ
              </h2>
              {p.canManage && (
                <details>
                  <summary className={summary}>Рассказать новость</summary>
                  <form
                    action={addProjectUpdateAction}
                    className="mt-3 flex flex-col items-start gap-3"
                  >
                    {ids}
                    <label className={`${label} w-full`}>
                      Что сделали
                      <textarea
                        name="body"
                        required
                        minLength={3}
                        maxLength={1000}
                        rows={3}
                        className={projectField}
                      />
                    </label>
                    <PendingButton pendingText="Публикуем…">
                      Опубликовать
                    </PendingButton>
                  </form>
                </details>
              )}
              <ol className="flex flex-col gap-4">
                {work.updates.map((u) => (
                  <li
                    key={u.id}
                    className="grid gap-x-4 gap-y-0.5 sm:grid-cols-[170px_minmax(0,1fr)]"
                  >
                    <time dateTime={u.createdAt} className="font-medium">
                      {fullDate(u.createdAt)}
                    </time>
                    <div>
                      <p className="break-words whitespace-pre-line">
                        {u.body}
                      </p>
                      {p.canManage && (
                        <form action={removeProjectUpdateAction}>
                          {ids}
                          <input type="hidden" name="update_id" value={u.id} />
                          <PendingButton
                            variant="ghost"
                            className="text-danger px-0! text-sm"
                            pendingText="…"
                          >
                            Удалить новость
                          </PendingButton>
                        </form>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
          {comments}
        </div>

        <aside className="flex min-w-0 flex-col gap-4">
          <Card className="flex flex-col gap-3 sm:p-5">
            <h2 className="text-lg">
              Участники, {p.supporters + 1}
              {p.maxSupporters ? ` из ${p.maxSupporters + 1}` : ""}
            </h2>
            <ul className="flex flex-col gap-2.5">
              <Person
                s={{ name: p.authorName, nick: p.authorNick, mine: p.isAuthor }}
                brought={["организатор", work.brought[p.authorId]]
                  .filter(Boolean)
                  .join(" · ")}
              />
              {p.supporterList?.map((s) => (
                <Person
                  key={s.userId}
                  s={s}
                  brought={work.brought[s.userId] || promise(s)}
                >
                  {p.canManage && (
                    <form action={removeSupporterAction}>
                      {ids}
                      <input type="hidden" name="user_id" value={s.userId} />
                      <PendingButton
                        variant="ghost"
                        className="text-danger px-3 text-sm"
                        pendingText="…"
                        aria-label={`Убрать ${s.name}`}
                      >
                        Убрать
                      </PendingButton>
                    </form>
                  )}
                </Person>
              ))}
            </ul>
            {p.supporterList === null && p.supporters > 0 && (
              <p className="text-ink-muted text-sm">
                Остальных участников видят вошедшие игроки.
              </p>
            )}
            {p.mySupport && canAct && (
              <details>
                <summary className="text-ink-muted inline-flex min-h-11 cursor-pointer items-center text-sm">
                  Моё участие
                </summary>
                <form
                  action={joinSupportAction}
                  className="flex flex-col gap-3"
                >
                  {ids}
                  <label className={label}>
                    Чем помогу
                    <select
                      name="need_id"
                      defaultValue={p.mySupport.needId ?? ""}
                      className={projectField}
                    >
                      <option value="">Готов помочь везде</option>
                      {p.needs
                        .filter((n) => !n.done)
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.title}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className={label}>
                    Сколько принесу
                    <input
                      name="quantity"
                      type="number"
                      min={1}
                      max={100000}
                      defaultValue={p.mySupport.quantity ?? undefined}
                      className={projectField}
                    />
                  </label>
                  <label className={label}>
                    Заметка организатору
                    <input
                      name="note"
                      maxLength={200}
                      defaultValue={p.mySupport.note}
                      className={projectField}
                    />
                  </label>
                  <PendingButton variant="secondary" pendingText="Сохраняем…">
                    Сохранить
                  </PendingButton>
                </form>
                <form action={leaveSupportAction} className="mt-2">
                  {ids}
                  <PendingButton
                    variant="ghost"
                    className="text-danger w-full text-sm"
                    pendingText="…"
                  >
                    Выйти из проекта
                  </PendingButton>
                </form>
              </details>
            )}
          </Card>

          <Card className="flex flex-col gap-3 sm:p-5">
            <h2 className="text-lg">{work.route ? "Трасса" : "Место"}</h2>
            {work.route ? (
              <>
                <PlaceCard
                  place={work.route.place}
                  route={work.route}
                  back={back}
                />
                {work.route.done > 0 && (
                  <p className="text-ink-muted text-sm">
                    Красным показан готовый участок: {work.route.done}%.
                  </p>
                )}
              </>
            ) : (
              coords && (
                <MiniMap
                  dim={p.dimension}
                  x={p.x!}
                  z={p.z!}
                  icon="flag"
                  label={`Место проекта: ${coords}`}
                />
              )
            )}
            {(p.place || !work.route) && (
              <p className="break-words">
                {p.place || "Место не указано"}
                <span className="text-ink-muted">
                  {" "}
                  · {DIM_NAMES[p.dimension]}
                </span>
              </p>
            )}
            {coords && (
              <p className="flex flex-wrap items-center gap-2 font-mono text-sm">
                {coords}
                <CopyButton
                  text={coords}
                  label="Скопировать"
                  className="min-h-9 px-3 text-xs"
                />
              </p>
            )}
          </Card>

          {(work.meeting || (work.canMeet && p.canManage)) && (
            <Card className="flex flex-col gap-3 sm:p-5">
              <h2 className="text-lg">Ближайший сбор</h2>
              {work.meeting ? (
                <>
                  <p>
                    <LocalTime iso={work.meeting.startsAt} />
                    <span className="text-ink-muted block text-sm">
                      {work.meeting.title}
                    </span>
                  </p>
                  <ButtonLink
                    href={`/social/calendar/${work.meeting.id}`}
                    variant="secondary"
                  >
                    К событию
                  </ButtonLink>
                </>
              ) : (
                <>
                  <p className="text-ink-muted">Сбор пока не назначен.</p>
                  <ButtonLink
                    href={`/social/calendar/new?project=${p.id}`}
                    variant="secondary"
                  >
                    Назначить сбор
                  </ButtonLink>
                </>
              )}
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
