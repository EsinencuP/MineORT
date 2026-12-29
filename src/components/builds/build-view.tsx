import Link from "next/link";
import type { ReactNode } from "react";
import {
  answerBuildInviteAction,
  likeBuildAction,
  removeBuildAction,
  reportBuildAction,
} from "@/app/actions/builds";
import { PlaceCard } from "@/components/map/mini-map";
import { PendingButton } from "@/components/social/pending-button";
import { BookmarkControl } from "@/components/social/thread-controls";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { BUILD_CATEGORIES } from "@/lib/social/build-rules";
import type { Build } from "@/lib/social/builds";
import { fullDate } from "@/lib/site/dates";
import { Stage } from "./stage";

const field =
  "bg-paper text-ink border-line w-full rounded-xl border px-3 py-2 text-base sm:text-sm";
const summary =
  "text-ink-muted hover:bg-well rounded-btn inline-flex min-h-11 cursor-pointer list-none items-center px-3 text-sm";

export type BuildViewProps = {
  build: Build;
  viewer: { signedIn: boolean; canAct: boolean; canModerate: boolean };
  /** Bookmarks belong to the discussions module, which can be off. */
  bookmarks: boolean;
  back: string;
  comments?: ReactNode;
};

/** Page of a build (approved screen A). The same build is shown in the card of its Atlas marker. */
export function BuildView({
  build: b,
  viewer,
  bookmarks,
  back,
  comments,
}: BuildViewProps) {
  const id = <input type="hidden" name="build_id" value={b.id} />;
  const returnTo = <input type="hidden" name="return_to" value={back} />;
  return (
    <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-w-0 flex-col gap-4">
        {b.hidden && (
          <p className="bg-warn-bg text-warn rounded-btn px-4 py-3">
            Постройку скрыл модератор
            {b.hiddenReason ? `: ${b.hiddenReason}` : ""}. Её видите только вы и
            модерация.
          </p>
        )}
        {b.invited && (
          <Card className="flex flex-wrap items-center gap-3 sm:p-5">
            <p className="min-w-52 flex-1">
              {b.authors[0].name} указывает вас соавтором этой постройки. Ваш
              ник появится здесь после согласия.
            </p>
            <form
              action={answerBuildInviteAction}
              className="flex flex-wrap gap-2"
            >
              {id}
              {returnTo}
              <PendingButton name="answer" value="yes" pendingText="…">
                Согласиться
              </PendingButton>
              <PendingButton
                name="answer"
                value="no"
                variant="ghost"
                pendingText="…"
              >
                Отказаться
              </PendingButton>
            </form>
          </Card>
        )}
        <Stage
          title={b.title}
          images={b.images.map((i) => ({
            src: `/api/media/${i.id}`,
            thumb: `/api/media/${i.id}?size=thumb`,
          }))}
        />
        <div>
          <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] leading-tight break-words">
            {b.title}
          </h1>
          {b.description && (
            <p className="mt-2 max-w-[62ch] break-words whitespace-pre-line">
              {b.description}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {viewer.canAct ? (
            <form action={likeBuildAction}>
              {id}
              {returnTo}
              <PendingButton
                variant={b.liked ? "primary" : "secondary"}
                aria-pressed={b.liked}
                pendingText="…"
              >
                ♥ Нравится{b.likes > 0 && `, ${b.likes}`}
              </PendingButton>
            </form>
          ) : (
            <StatusBadge>Нравится: {b.likes}</StatusBadge>
          )}
          {viewer.canAct && bookmarks && (
            <BookmarkControl
              type="build"
              id={b.id}
              saved={b.bookmarked}
              back={back}
            />
          )}
          {b.mine && (
            <ButtonLink
              href={`/social/builds/${b.id}/edit`}
              variant="secondary"
            >
              Изменить
            </ButtonLink>
          )}
          {b.coAuthor && (
            <form action={answerBuildInviteAction}>
              {id}
              {returnTo}
              <PendingButton
                name="answer"
                value="no"
                variant="ghost"
                pendingText="…"
              >
                Убрать меня из авторов
              </PendingButton>
            </form>
          )}
          {viewer.canAct && !b.mine && !b.hidden && (
            <details className="open:w-full">
              <summary className={summary}>Пожаловаться</summary>
              <form
                action={reportBuildAction}
                className="flex max-w-md flex-col items-start gap-2 pb-2"
              >
                {id}
                {returnTo}
                <label className="w-full text-sm">
                  Что не так?
                  <textarea
                    name="reason"
                    required
                    minLength={3}
                    maxLength={500}
                    rows={3}
                    className={field}
                  />
                </label>
                <PendingButton>Отправить жалобу</PendingButton>
              </form>
            </details>
          )}
          {viewer.canModerate && !b.mine && (
            <details className="open:w-full">
              <summary className={summary}>Модерация</summary>
              <form
                action={removeBuildAction}
                className="flex max-w-md flex-col items-start gap-2 pb-2"
              >
                {id}
                <label className="w-full text-sm">
                  Причина
                  <input
                    name="reason"
                    required
                    minLength={3}
                    maxLength={300}
                    className={`${field} min-h-11`}
                  />
                </label>
                <span className="flex flex-wrap gap-2">
                  <PendingButton name="mode" value="hide" pendingText="…">
                    Скрыть
                  </PendingButton>
                  <PendingButton
                    name="mode"
                    value="delete"
                    variant="danger"
                    pendingText="…"
                  >
                    Удалить
                  </PendingButton>
                </span>
              </form>
            </details>
          )}
        </div>
        {comments}
        {!viewer.signedIn && (
          <p className="text-ink-muted text-sm">
            <Link href="/login" className="underline underline-offset-4">
              Войдите
            </Link>
            , чтобы читать и писать комментарии.
          </p>
        )}
      </div>
      <aside className="flex min-w-0 flex-col gap-4">
        <Card className="sm:p-5">
          <h2 className="mb-2 text-lg">О постройке</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="text-ink-muted">
              {b.authors.length > 1 ? "Авторы" : "Автор"}
            </dt>
            <dd className="text-right font-medium">
              {b.authors.map((a, n) => (
                <span key={a.name}>
                  {n > 0 && ", "}
                  {a.nick ? (
                    <Link
                      href={`/players/${a.nick}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {a.nick}
                    </Link>
                  ) : (
                    a.name
                  )}
                </span>
              ))}
              {b.waiting.length > 0 && (
                <span className="text-ink-muted block text-sm font-normal">
                  ждём согласия: {b.waiting.join(", ")}
                </span>
              )}
            </dd>
            <dt className="text-ink-muted">Категория</dt>
            <dd className="text-right font-medium">
              {BUILD_CATEGORIES[b.category]}
            </dd>
            <dt className="text-ink-muted">Опубликовано</dt>
            <dd className="text-right font-medium">{fullDate(b.createdAt)}</dd>
            <dt className="text-ink-muted">Проект</dt>
            <dd className="text-right font-medium">
              {b.project ? (
                <Link
                  href={`/social/projects/${b.project.id}`}
                  className="underline underline-offset-4"
                >
                  {b.project.title}
                </Link>
              ) : (
                "Без проекта"
              )}
            </dd>
          </dl>
        </Card>
        <Card className="flex flex-col gap-3 sm:p-5">
          <h2 className="text-lg">Место</h2>
          <PlaceCard place={b.place} back={back} />
          {b.mine && b.markerId && (
            <p className="text-ink-muted text-sm">
              Место видят те, кому видна ваша метка на карте.
            </p>
          )}
        </Card>
      </aside>
    </div>
  );
}
