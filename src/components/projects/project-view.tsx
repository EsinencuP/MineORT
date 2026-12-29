import Link from "next/link";
import type { ReactNode } from "react";
import { followAction } from "@/app/actions/discussions";
import {
  addProjectUpdateAction,
  cancelProjectAction,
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
import { buttonClass } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { LongText } from "@/components/ui/long-text";
import { DialogButton, Menu, type MenuEntry } from "@/components/ui/menu";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StatusBadge, type BadgeTone } from "@/components/ui/status-badge";
import { Tabs, type Tab } from "@/components/ui/tabs";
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
const field = "field min-h-11 w-full font-normal";
const label = "flex flex-col gap-1.5 font-medium";

export type ProjectViewProps = {
  project: ProjectDetail;
  work: ProjectWork;
  viewer: { signedIn: boolean; canPublish: boolean };
  back: string;
  /** Is the news of the project followed; undefined where it cannot be. */
  following?: boolean;
  /** A moderator may close a project of somebody else. */
  canClose?: boolean;
  /** Posts of the feed about the project. */
  posts?: ReactNode;
  comments?: ReactNode;
};

const collected = (n: Need) =>
  n.quantityNeeded
    ? `${amountText(n.quantityDone, "")} из ${amountText(n.quantityNeeded, n.unit)}`
    : n.done
      ? "Сделано"
      : "Нужно";

const share = (n: Need) =>
  n.done
    ? 100
    : n.quantityNeeded
      ? Math.min(100, Math.round((n.quantityDone / n.quantityNeeded) * 100))
      : 0;

function Stages({ stages, back }: { stages: Stage[]; back: string }) {
  return (
    <ol className="max-w-3xl">
      {stages.map((s, n) => (
        <li key={s.id} className="flex gap-3">
          <span aria-hidden="true" className="flex flex-col items-center">
            <span
              className={`rounded-chip inline-flex size-7 shrink-0 items-center justify-center border-2 ${
                s.status === "done"
                  ? "border-brand-600 bg-brand-600 text-on-brand"
                  : s.status === "now"
                    ? "border-brand-600 bg-surface text-brand-700"
                    : "border-line bg-surface text-ink-muted"
              }`}
            >
              {s.status === "done" ? (
                <Icon name="check" size={16} />
              ) : (
                <span className="text-sm font-semibold">{n + 1}</span>
              )}
            </span>
            {n < stages.length - 1 && (
              <span
                className={`w-0.5 flex-1 ${s.status === "done" ? "bg-brand-600" : "bg-line"}`}
              />
            )}
          </span>
          <div className="min-w-0 pb-5">
            <p className="font-semibold break-words">
              {s.place ? (
                <a
                  href={mapHref(s.place.id, back)}
                  className="text-brand-700 underline underline-offset-4"
                >
                  {s.title}
                </a>
              ) : (
                s.title
              )}
            </p>
            <p className="text-ink-muted text-sm break-words">
              {STAGE_STATUS[s.status]}
              {s.note && `. ${s.note}`}
            </p>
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
    <li className="border-line bg-surface rounded-btn flex items-center gap-3 border p-3">
      <MinecraftAvatar nick={s.nick} size={40} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">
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
          {s.mine && <span className="text-ink-muted font-normal"> (вы)</span>}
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
  [s.needTitle && `${s.needTitle}${s.quantity ? ` ${s.quantity}` : ""}`, s.note]
    .filter(Boolean)
    .join(", ");

/** Page of a project. Its route and stages are also in the cards of the Atlas map. */
export function ProjectView({
  project: p,
  work,
  viewer,
  back,
  following,
  canClose,
  posts,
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
  const needed = p.needs.filter((n) => !n.done);
  const pledged = p.needs.filter((n) => n.pledged > 0);
  const inside = !!p.mySupport || p.isAuthor;
  const coords =
    p.x !== null && p.z !== null
      ? `${p.x} ${p.y ?? ""} ${p.z}`.replace(/\s+/g, " ")
      : null;

  const contribute = canAct && inside && needed.length > 0 && (
    <DialogButton
      label="Отметить вклад"
      className={buttonClass(p.canManage ? "secondary" : "primary")}
    >
      <form action={contributeAction} className="flex flex-col gap-3">
        {ids}
        <label className={label}>
          Что вы принесли или сделали
          <select name="need_id" required className={field}>
            {needed.map((n) => (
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
            className={field}
          />
        </label>
        <label className={label}>
          Заметка, по желанию
          <input
            name="note"
            maxLength={200}
            placeholder="Например: в сундуке у станции"
            className={field}
          />
        </label>
        <PendingButton pendingText="Отправляем…">
          {p.isAuthor ? "Записать" : "Отправить организатору"}
        </PendingButton>
      </form>
    </DialogButton>
  );

  const menu: (MenuEntry | false | undefined | null)[] = [
    following !== undefined && {
      label: following ? "Не следить за новостями" : "Следить за новостями",
      icon: following ? "bell-off" : "bell",
      action: followAction,
      fields: {
        type: "project",
        target: p.id,
        return_to: back,
        remove: following ? "1" : "0",
      },
    },
    p.mySupport &&
      canAct && {
        label: "Чем я помогу",
        icon: "edit",
        dialog: (
          <form action={joinSupportAction} className="flex flex-col gap-3">
            {ids}
            <label className={label}>
              Чем помогу
              <select
                name="need_id"
                defaultValue={p.mySupport.needId ?? ""}
                className={field}
              >
                <option value="">Где скажут</option>
                {needed.map((n) => (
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
                className={field}
              />
            </label>
            <label className={label}>
              Заметка организатору
              <input
                name="note"
                maxLength={200}
                defaultValue={p.mySupport.note}
                className={field}
              />
            </label>
            <PendingButton pendingText="Сохраняем…">Сохранить</PendingButton>
          </form>
        ),
      },
    p.mySupport &&
      canAct && {
        label: "Выйти из проекта",
        icon: "logout",
        danger: true,
        action: leaveSupportAction,
        fields: { project_id: p.id, return_to: back },
      },
    canClose && {
      label: "Закрыть проект",
      icon: "trash",
      danger: true,
      dialog: (
        <form action={cancelProjectAction} className="flex flex-col gap-3">
          <input type="hidden" name="project_id" value={p.id} />
          <input type="hidden" name="return_to" value="/social/projects" />
          <label className={label}>
            Причина закрытия
            <input name="reason" className={field} />
          </label>
          <PendingButton variant="danger" pendingText="Закрываем…">
            Закрыть проект
          </PendingButton>
        </form>
      ),
    },
  ];

  const needs = (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6">
      <Card
        id="needs"
        aria-label="Что нужно"
        className="flex flex-col gap-3 py-2 sm:py-2"
      >
        {p.needs.length === 0 ? (
          <p className="py-2">Организатор ещё не указал, что нужно.</p>
        ) : (
          <ul className="divide-line divide-y">
            {p.needs.map((n) => (
              <li
                key={n.id}
                data-need-id={n.id}
                className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[minmax(0,1fr)_16rem]"
              >
                <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <b className="font-semibold break-words">{n.title}</b>
                  <span className="text-ink-muted tabular-nums">
                    {collected(n)}
                  </span>
                </span>
                <ProgressBar value={share(n)} label={`Собрано: ${n.title}`} />
              </li>
            ))}
          </ul>
        )}
        {pledged.length > 0 && (
          <p className="text-ink-muted pb-2 text-sm">
            Обещали принести:{" "}
            {pledged
              .map((n) => `${n.title} ${amountText(n.pledged, n.unit)}`)
              .join(", ")}
          </p>
        )}
      </Card>
      <div className="flex min-w-0 flex-col gap-4">
        <Card aria-label="Место" className="flex flex-col gap-3">
          {work.route ? (
            <PlaceCard
              place={work.route.place}
              route={work.route}
              back={back}
            />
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
              <span className="text-ink-muted block text-sm">
                {DIM_NAMES[p.dimension]}
              </span>
            </p>
          )}
          {coords && (
            <p className="flex flex-wrap items-center justify-between gap-2 font-mono">
              {coords}
              <CopyButton text={coords} label="Копировать" />
            </p>
          )}
        </Card>
      </div>
    </div>
  );

  const news = (
    <div className="flex max-w-3xl flex-col gap-5">
      {p.canManage && (
        <DialogButton
          label="Рассказать новость"
          icon="edit"
          className={buttonClass("secondary", "self-start")}
        >
          <form action={addProjectUpdateAction} className="flex flex-col gap-3">
            {ids}
            <label className={label}>
              Что сделали
              <textarea
                name="body"
                required
                minLength={3}
                maxLength={1000}
                rows={4}
                className={field}
              />
            </label>
            <PendingButton pendingText="Публикуем…">Опубликовать</PendingButton>
          </form>
        </DialogButton>
      )}
      {work.updates.length > 0 ? (
        <ol className="flex flex-col gap-4">
          {work.updates.map((u) => (
            <li key={u.id} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <time
                  dateTime={u.createdAt}
                  className="text-ink-muted block text-sm"
                >
                  {fullDate(u.createdAt)}
                </time>
                <p className="max-w-[68ch] break-words whitespace-pre-line">
                  {u.body}
                </p>
              </div>
              {p.canManage && (
                <Menu
                  label="Действия с новостью"
                  entries={[
                    {
                      label: "Удалить новость",
                      icon: "trash",
                      danger: true,
                      action: removeProjectUpdateAction,
                      fields: {
                        project_id: p.id,
                        return_to: back,
                        update_id: u.id,
                      },
                    },
                  ]}
                />
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-ink-muted">Организатор ещё ничего не рассказывал.</p>
      )}
      {posts}
    </div>
  );

  const people = (
    <>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        <Person
          s={{ name: p.authorName, nick: p.authorNick, mine: p.isAuthor }}
          brought={["Организатор", work.brought[p.authorId]]
            .filter(Boolean)
            .join(", ")}
        />
        {p.supporterList?.map((s) => (
          <Person
            key={s.userId}
            s={s}
            brought={work.brought[s.userId] || promise(s)}
          >
            {p.canManage && (
              <Menu
                label={`Действия с участником ${s.name}`}
                entries={[
                  {
                    label: "Убрать из проекта",
                    icon: "close",
                    danger: true,
                    action: removeSupporterAction,
                    fields: {
                      project_id: p.id,
                      return_to: back,
                      user_id: s.userId,
                    },
                  },
                ]}
              />
            )}
          </Person>
        ))}
      </ul>
      {p.supporterList === null && p.supporters > 0 && (
        <p className="text-ink-muted mt-3">
          Остальных участников видят вошедшие игроки.
        </p>
      )}
      {p.maxSupporters && (
        <p className="text-ink-muted mt-3">
          Нужно не больше {p.maxSupporters + 1} человек.
        </p>
      )}
    </>
  );

  const tabs: (Tab | false | null | undefined | "" | 0)[] = [
    { id: "needs", label: "Что нужно", count: needed.length, content: needs },
    work.stages.length > 0 && {
      id: "stages",
      label: "Этапы",
      count: work.stages.length,
      content: <Stages stages={work.stages} back={back} />,
    },
    {
      id: "news",
      label: "Новости",
      count: work.updates.length,
      content: news,
    },
    {
      id: "people",
      label: "Участники",
      count: p.supporters + 1,
      content: people,
    },
    !!comments && { id: "talk", label: "Обсуждение", content: comments },
  ];

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-80">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1>{p.title}</h1>
            <StatusBadge tone={PROJECT_TONE[p.status]}>
              {STATUS_LABEL[p.status]}
            </StatusBadge>
          </div>
          {p.status === "cancelled" && (
            <p className="text-danger mt-1">
              Проект закрыт{p.cancelReason ? `: ${p.cancelReason}` : ""}.
            </p>
          )}
          {p.description && <LongText text={p.description} className="mt-1" />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!viewer.signedIn && open && (
            <ButtonLink href={`/login?return_to=${encodeURIComponent(back)}`}>
              Войти и помочь
            </ButtonLink>
          )}
          {canAct && !inside && (
            <form action={joinSupportAction}>
              {ids}
              <PendingButton pendingText="…">Присоединиться</PendingButton>
            </form>
          )}
          {contribute}
          {p.canManage && (
            <ButtonLink href={`/social/projects/${p.id}/edit`}>
              Настроить
            </ButtonLink>
          )}
          <Menu
            label="Действия с проектом"
            entries={menu.filter((entry) => !!entry)}
          />
        </div>
      </header>
      {viewer.signedIn && !viewer.canPublish && open && (
        <p>
          Помогать могут участники сервера.{" "}
          <Link
            href="/onboarding/minecraft"
            className="text-brand-700 font-semibold underline underline-offset-4"
          >
            Получить доступ
          </Link>
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-8 gap-y-2">
        <ProgressBar
          value={p.progress}
          label="Готовность проекта"
          className="w-full max-w-md"
        />
        {work.meeting ? (
          <Link
            href={`/social/calendar/${work.meeting.id}`}
            className="text-brand-700 inline-flex min-h-11 items-center gap-2 font-semibold"
          >
            <Icon name="calendar" />
            <span>
              Сбор <LocalTime iso={work.meeting.startsAt} short />
            </span>
          </Link>
        ) : (
          work.canMeet &&
          p.canManage && (
            <Link
              href={`/social/calendar/new?project=${p.id}`}
              className="text-brand-700 inline-flex min-h-11 items-center gap-2 font-semibold"
            >
              <Icon name="calendar" />
              Назначить сбор
            </Link>
          )
        )}
      </div>

      {work.waiting.length > 0 && (
        <Card
          aria-labelledby="waiting"
          className="border-brand-600 py-3 sm:py-3"
        >
          <h2 id="waiting" className="text-lg">
            {p.isAuthor ? "Ждут вашего ответа" : "Ждёт организатора"}
          </h2>
          <ul className="divide-line divide-y">
            {work.waiting.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2"
              >
                <p className="min-w-48 flex-1 break-words">
                  {c.mine ? "Ваш вклад" : c.name}:{" "}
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
                    className="flex flex-wrap items-center gap-2"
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
                        className="field min-h-11 w-24"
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
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Tabs label="Разделы проекта" tabs={tabs.filter((tab) => !!tab)} />
    </div>
  );
}
