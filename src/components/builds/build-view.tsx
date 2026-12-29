import Link from "next/link";
import type { ReactNode } from "react";
import {
  answerBuildInviteAction,
  removeBuildAction,
  reportBuildAction,
} from "@/app/actions/builds";
import { PlaceCard } from "@/components/map/mini-map";
import { PendingButton } from "@/components/social/pending-button";
import { BookmarkButton, LikeButton } from "@/components/social/toggles";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { LongText } from "@/components/ui/long-text";
import { Menu, type MenuEntry } from "@/components/ui/menu";
import { RowLink, RowList } from "@/components/ui/row";
import { BUILD_CATEGORIES } from "@/lib/social/build-rules";
import type { Build } from "@/lib/social/builds";
import { fullDate } from "@/lib/site/dates";
import { Stage } from "./stage";

export type BuildViewProps = {
  build: Build;
  viewer: { signedIn: boolean; canAct: boolean; canModerate: boolean };
  /** Bookmarks belong to the discussions module, which can be off. */
  bookmarks: boolean;
  back: string;
  comments?: ReactNode;
};

/** A window with a reason and one or two answers. */
function ReasonForm({
  action,
  fields,
  label,
  children,
}: {
  action: (data: FormData) => Promise<void>;
  fields: Record<string, string>;
  label: string;
  children: ReactNode;
}) {
  return (
    <form action={action} className="flex flex-col gap-3">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className="flex flex-col gap-1.5 font-medium">
        {label}
        <textarea
          name="reason"
          required
          minLength={3}
          maxLength={300}
          rows={3}
          className="field w-full font-normal"
        />
      </label>
      <div className="flex flex-wrap gap-2">{children}</div>
    </form>
  );
}

/** Page of a build: the picture, beside it everything about it, comments below. */
export function BuildView({
  build: b,
  viewer,
  bookmarks,
  back,
  comments,
}: BuildViewProps) {
  const fields = { build_id: b.id, return_to: back };
  const entries: (MenuEntry | false)[] = [
    b.mine && {
      label: "Изменить",
      icon: "edit",
      href: `/social/builds/${b.id}/edit`,
    },
    b.coAuthor && {
      label: "Убрать меня из авторов",
      icon: "logout",
      action: answerBuildInviteAction,
      fields: { ...fields, answer: "no" },
    },
    viewer.canAct &&
      !b.mine &&
      !b.hidden && {
        label: "Пожаловаться",
        icon: "flag",
        dialog: (
          <ReasonForm
            action={reportBuildAction}
            fields={fields}
            label="Что не так?"
          >
            <PendingButton>Отправить жалобу</PendingButton>
          </ReasonForm>
        ),
      },
    viewer.canModerate &&
      !b.mine && {
        label: "Скрыть или удалить",
        icon: "shield",
        danger: true,
        dialog: (
          <ReasonForm
            action={removeBuildAction}
            fields={{ build_id: b.id }}
            label="Причина"
          >
            <PendingButton
              name="mode"
              value="hide"
              variant="secondary"
              pendingText="…"
            >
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
          </ReasonForm>
        ),
      },
  ];
  return (
    <div className="flex flex-col gap-6">
      {b.hidden && (
        <p className="bg-warn-bg text-warn rounded-btn px-4 py-3">
          Постройку скрыл модератор
          {b.hiddenReason ? `: ${b.hiddenReason}` : ""}. Её видите только вы и
          модерация.
        </p>
      )}
      {b.invited && (
        <Card className="border-brand-600 flex flex-wrap items-center gap-3 py-3">
          <p className="min-w-52 flex-1">
            {b.authors[0].name} указывает вас соавтором этой постройки.
          </p>
          <form
            action={answerBuildInviteAction}
            className="flex flex-wrap gap-2"
          >
            <input type="hidden" name="build_id" value={b.id} />
            <input type="hidden" name="return_to" value={back} />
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
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Stage
          title={b.title}
          images={b.images.map((i) => ({
            src: `/api/media/${i.id}`,
            thumb: `/api/media/${i.id}?size=thumb`,
          }))}
        />
        <div className="flex min-w-0 flex-col gap-3">
          <div>
            <h1>{b.title}</h1>
            <p className="mt-1">
              {b.authors.map((a, n) => (
                <span key={a.name}>
                  {n > 0 && ", "}
                  {a.nick ? (
                    <Link
                      href={`/players/${a.nick}`}
                      className="font-semibold underline-offset-4 hover:underline"
                    >
                      {a.nick}
                    </Link>
                  ) : (
                    <b className="font-semibold">{a.name}</b>
                  )}
                </span>
              ))}
            </p>
            {b.waiting.length > 0 && (
              <p className="text-ink-muted text-sm">
                Ждём согласия: {b.waiting.join(", ")}
              </p>
            )}
            <p className="text-ink-muted text-sm">
              {BUILD_CATEGORIES[b.category]}, {fullDate(b.createdAt)}
            </p>
          </div>
          <div className="-ml-3 flex items-center">
            {viewer.canAct ? (
              <LikeButton
                type="build"
                id={b.id}
                likes={b.likes}
                liked={b.liked}
                back={back}
              />
            ) : (
              b.likes > 0 && (
                <span className="text-ink-muted inline-flex min-h-11 items-center gap-2 px-3">
                  <Icon name="heart" size={24} />
                  <span className="sr-only">Нравится:</span> {b.likes}
                </span>
              )
            )}
            {viewer.canAct && bookmarks && (
              <BookmarkButton
                type="build"
                id={b.id}
                saved={b.bookmarked}
                back={back}
              />
            )}
            <Menu
              label="Действия с постройкой"
              className="ml-auto"
              entries={entries.filter((entry) => !!entry)}
            />
          </div>
          {b.description && <LongText text={b.description} />}
          {b.place && (
            <Card aria-label="Место" className="flex flex-col gap-3">
              <PlaceCard place={b.place} back={back} />
            </Card>
          )}
          {b.project && (
            <RowList>
              <li>
                <RowLink
                  href={`/social/projects/${b.project.id}`}
                  icon="hammer"
                  title={b.project.title}
                  note="Проект"
                />
              </li>
            </RowList>
          )}
        </div>
      </div>
      {comments}
      {!viewer.signedIn && (
        <div className="flex flex-wrap items-center gap-3">
          <p>Комментарии видят вошедшие игроки.</p>
          <ButtonLink
            href={`/login?return_to=${encodeURIComponent(back)}`}
            variant="secondary"
          >
            Войти
          </ButtonLink>
        </div>
      )}
    </div>
  );
}
