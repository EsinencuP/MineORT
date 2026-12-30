import Link from "next/link";
import {
  addCommentAction,
  deleteCommentAction,
  readThreadAction,
  reportCommentAction,
} from "@/app/actions/discussions";
import { PlayerName } from "@/components/players/player-name";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { PendingButton } from "@/components/social/pending-button";
import { RichText } from "@/components/social/rich-text";
import { ButtonLink } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { Menu, type MenuEntry } from "@/components/ui/menu";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  discussionsEnabled,
  getThread,
  threadPath,
  type ThreadType,
} from "@/lib/community/discussions";
import { safely } from "@/lib/safe";
import { shortDate } from "@/lib/site/dates";
import type { Viewer } from "@/lib/social/viewer";

/** How many comments are open at once; the older ones are one press away. */
const SHOWN = 10;

type Comment = NonNullable<
  Awaited<ReturnType<typeof getThread>>
>["comments"][number];

type ThreadProps = {
  comments: Comment[];
  viewer: Pick<Viewer, "userId" | "canPublish"> & { canModerate?: boolean };
  type: ThreadType;
  id: string;
  /** Keeps the reader on the page of the object after an action. */
  back?: string;
  focus?: string;
  canPin?: boolean;
};

function CommentForm({
  type,
  id,
  back,
  parent,
  canPin = false,
}: Pick<ThreadProps, "type" | "id" | "back" | "canPin"> & {
  parent?: string;
}) {
  return (
    <form action={addCommentAction} className="flex flex-col items-start gap-2">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="target" value={id} />
      {back && <input type="hidden" name="return_to" value={back} />}
      {parent && <input type="hidden" name="parent" value={parent} />}
      <textarea
        name="body"
        required
        maxLength={1500}
        rows={2}
        aria-label={parent ? "Ваш ответ" : "Ваш комментарий"}
        placeholder={parent ? "Ваш ответ" : "Написать комментарий"}
        className="field w-full"
      />
      <div className="flex w-full flex-wrap items-center justify-between gap-x-4">
        {canPin && !parent && (
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="pinned" /> Закрепить на доске гильдии
          </label>
        )}
        <PendingButton className="ml-auto">
          {parent ? "Ответить" : "Отправить"}
        </PendingButton>
      </div>
    </form>
  );
}

function CommentRow({
  comment,
  parent,
  viewer,
  type,
  id,
  back,
}: ThreadProps & { comment: Comment; parent?: Comment }) {
  const mine = comment.author_id === viewer.userId;
  const hidden = {
    comment: comment.id,
    ...(back ? { return_to: back } : {}),
  };
  const fields = Object.entries(hidden).map(([name, value]) => (
    <input key={name} type="hidden" name={name} value={value} />
  ));
  const entries: MenuEntry[] = [];
  if (mine || viewer.canModerate)
    entries.push({
      label: "Удалить",
      icon: "trash",
      danger: true,
      dialog: (
        <form action={deleteCommentAction} className="flex flex-col gap-4">
          {fields}
          <p>Комментарий исчезнет для всех.</p>
          <PendingButton variant="danger" pendingText="Удаляем…">
            Удалить комментарий
          </PendingButton>
        </form>
      ),
    });
  if (viewer.userId && !mine)
    entries.push({
      label: "Пожаловаться",
      icon: "flag",
      dialog: (
        <form action={reportCommentAction} className="flex flex-col gap-3">
          {fields}
          <textarea
            name="reason"
            aria-label="Причина жалобы"
            placeholder="Что не так"
            required
            minLength={3}
            maxLength={500}
            rows={3}
            className="field w-full"
          />
          <PendingButton>Отправить жалобу</PendingButton>
        </form>
      ),
    });
  return (
    <li
      id={`comment-${comment.id}`}
      className="target:bg-ok-bg grid scroll-mt-24 grid-cols-[40px_minmax(0,1fr)_auto] gap-x-3 py-3"
    >
      <MinecraftAvatar nick={comment.nick} size={40} />
      <div className="min-w-0">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <strong className="font-semibold">
            <PlayerName
              name={mine ? "Вы" : comment.author}
              look={comment.look}
            />
          </strong>
          <time
            dateTime={comment.created_at}
            className="text-ink-muted text-sm"
          >
            {shortDate(comment.created_at)}
          </time>
          {comment.pinned && <StatusBadge tone="warn">Закреплено</StatusBadge>}
          {viewer.userId && comment.unread && !mine && (
            <StatusBadge tone="info">Новое</StatusBadge>
          )}
        </p>
        {comment.parent_id && (
          <Link
            href={`?focus=${comment.parent_id}#comment-${comment.parent_id}`}
            className="text-ink-muted text-sm underline underline-offset-4"
          >
            {parent ? `Ответ для ${parent.author}` : "Ответ на комментарий"}
          </Link>
        )}
        <p className="max-w-[68ch] break-words whitespace-pre-wrap">
          <RichText body={comment.body} />
        </p>
        {viewer.canPublish && (
          <Disclosure label="Ответить">
            <CommentForm type={type} id={id} back={back} parent={comment.id} />
          </Disclosure>
        )}
      </div>
      {entries.length > 0 && (
        <Menu label="Действия с комментарием" entries={entries} />
      )}
    </li>
  );
}

/** The field to write in, then the comments from the newest one. */
export function ThreadView(props: ThreadProps) {
  const { comments, viewer, type, id, back, canPin, focus } = props;
  const byId = new Map(comments.map((c) => [c.id, c]));
  const unread = viewer.userId
    ? comments.filter((c) => c.unread && c.author_id !== viewer.userId).length
    : 0;
  const rows = (list: Comment[]) => (
    <ul className="divide-line divide-y">
      {list.map((comment) => (
        <CommentRow
          key={comment.id}
          {...props}
          comment={comment}
          parent={comment.parent_id ? byId.get(comment.parent_id) : undefined}
        />
      ))}
    </ul>
  );
  const older = comments.slice(SHOWN);
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      {viewer.canPublish && (
        <CommentForm type={type} id={id} back={back} canPin={canPin} />
      )}
      {!viewer.userId && (
        <ButtonLink
          href={`/login?return_to=${encodeURIComponent(back ?? threadPath(type, id))}`}
          variant="secondary"
          className="self-start"
        >
          Войти, чтобы ответить
        </ButtonLink>
      )}
      {unread > 0 && (
        <form action={readThreadAction}>
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="target" value={id} />
          {back && <input type="hidden" name="return_to" value={back} />}
          <PendingButton variant="ghost" className="-ml-4">
            Отметить прочитанными, {unread}
          </PendingButton>
        </form>
      )}
      {comments.length ? (
        rows(comments.slice(0, SHOWN))
      ) : (
        <p className="text-ink-muted">Комментариев пока нет.</p>
      )}
      {older.length > 0 && (
        <Disclosure
          label={`Показать ещё ${older.length}`}
          open={older.some((c) => c.id === focus)}
        >
          {rows(older)}
        </Disclosure>
      )}
    </div>
  );
}

/** Comments under an object of the site. Shows nothing when the discussion is not open to the viewer. */
export async function Thread({
  viewer,
  type,
  id,
  back,
  focus,
  canPin,
  title,
}: {
  viewer: Viewer;
  type: ThreadType;
  id: string;
  back?: string;
  focus?: string;
  canPin?: boolean;
  /** Absent in a tab: the tab itself is the name. */
  title?: string;
}) {
  if (!discussionsEnabled()) return null;
  const thread = await safely(
    "thread",
    () => getThread(viewer, type, id, focus),
    null,
  );
  if (!thread) return null;
  const { comments } = thread;
  return (
    <section aria-label={title ?? "Комментарии"}>
      {title && (
        <h2 className="mb-3">
          {title}
          {comments.length > 0 && `, ${comments.length}`}
        </h2>
      )}
      <ThreadView {...{ comments, viewer, type, id, back, focus, canPin }} />
    </section>
  );
}
