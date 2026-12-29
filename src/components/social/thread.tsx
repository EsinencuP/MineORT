import Link from "next/link";
import {
  addCommentAction,
  deleteCommentAction,
  readThreadAction,
  reportCommentAction,
} from "@/app/actions/discussions";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { PendingButton } from "@/components/social/pending-button";
import { RichText } from "@/components/social/rich-text";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  discussionsEnabled,
  getThread,
  type ThreadType,
} from "@/lib/community/discussions";
import { safely } from "@/lib/safe";
import { shortDate } from "@/lib/site/dates";
import type { Viewer } from "@/lib/social/viewer";

const TEXTAREA =
  "border-line bg-paper w-full rounded-xl border p-3 text-base sm:text-sm";
const SUMMARY =
  "text-ink-muted hover:text-ink inline-flex min-h-11 cursor-pointer items-center text-sm";

type Comment = NonNullable<
  Awaited<ReturnType<typeof getThread>>
>["comments"][number];

function CommentForm({
  type,
  id,
  back,
  parent,
  canPin = false,
}: {
  type: ThreadType;
  id: string;
  back?: string;
  parent?: string;
  canPin?: boolean;
}) {
  return (
    <form action={addCommentAction} className="flex flex-col items-start gap-2">
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="target" value={id} />
      {back && <input type="hidden" name="return_to" value={back} />}
      {parent && <input type="hidden" name="parent" value={parent} />}
      <label className="w-full text-sm">
        {parent ? "Ваш ответ" : "Ваш комментарий"}
        <textarea
          name="body"
          required
          maxLength={1500}
          rows={parent ? 2 : 3}
          className={TEXTAREA}
        />
      </label>
      {canPin && !parent && (
        <label className="text-sm">
          <input type="checkbox" name="pinned" /> Закрепить на доске гильдии
        </label>
      )}
      <PendingButton>{parent ? "Ответить" : "Отправить"}</PendingButton>
    </form>
  );
}

/** The comments themselves. `back` keeps the reader on the page of the object after an action. */
export function CommentList({
  comments,
  viewer,
  type,
  id,
  back,
}: {
  comments: Comment[];
  viewer: Pick<Viewer, "userId" | "canPublish"> & { canModerate?: boolean };
  type: ThreadType;
  id: string;
  back?: string;
}) {
  return (
    <ul>
      {comments.map((comment) => {
        const mine = comment.author_id === viewer.userId;
        return (
          <li
            key={comment.id}
            id={`comment-${comment.id}`}
            className={`border-line grid scroll-mt-24 grid-cols-[32px_minmax(0,1fr)] gap-3 border-b py-3.5 ${mine ? "bg-well/60 rounded-btn -mx-3 px-3" : ""}`}
          >
            <MinecraftAvatar nick={comment.nick} size={32} />
            <div>
              <p className="flex flex-wrap items-baseline gap-x-2">
                <strong>{mine ? "Вы" : comment.author}</strong>
                <time
                  dateTime={comment.created_at}
                  className="text-ink-muted text-sm"
                >
                  {shortDate(comment.created_at)}
                </time>
                {comment.pinned && (
                  <StatusBadge tone="warn">Закреплено</StatusBadge>
                )}
                {viewer.userId && comment.unread && !mine && (
                  <StatusBadge tone="info">Новое</StatusBadge>
                )}
              </p>
              {comment.parent_id && (
                <Link
                  href={`?focus=${comment.parent_id}#comment-${comment.parent_id}`}
                  className="text-brand-700 text-sm underline"
                >
                  В ответ на сообщение
                </Link>
              )}
              <p className="mt-1 break-words whitespace-pre-wrap">
                <RichText body={comment.body} />
              </p>
              <div className="flex flex-wrap gap-x-5">
                {viewer.canPublish && (
                  <details className="open:w-full">
                    <summary className={SUMMARY}>Ответить</summary>
                    <CommentForm
                      type={type}
                      id={id}
                      back={back}
                      parent={comment.id}
                    />
                  </details>
                )}
                {(mine || viewer.canModerate) && (
                  <details className="open:w-full">
                    <summary className={SUMMARY}>Удалить</summary>
                    <form
                      action={deleteCommentAction}
                      className="flex flex-wrap items-center gap-3 pb-2 text-sm"
                    >
                      <input type="hidden" name="comment" value={comment.id} />
                      {back && (
                        <input type="hidden" name="return_to" value={back} />
                      )}
                      Комментарий исчезнет для всех.
                      <PendingButton variant="danger" pendingText="Удаляем…">
                        Удалить комментарий
                      </PendingButton>
                    </form>
                  </details>
                )}
                {viewer.userId && !mine && (
                  <details className="open:w-full">
                    <summary className={SUMMARY}>Пожаловаться</summary>
                    <form
                      action={reportCommentAction}
                      className="flex flex-col items-start gap-2 pb-2"
                    >
                      <input type="hidden" name="comment" value={comment.id} />
                      {back && (
                        <input type="hidden" name="return_to" value={back} />
                      )}
                      <textarea
                        name="reason"
                        aria-label="Причина жалобы"
                        required
                        minLength={3}
                        maxLength={500}
                        className={TEXTAREA}
                      />
                      <PendingButton variant="ghost">
                        Отправить жалобу
                      </PendingButton>
                    </form>
                  </details>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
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
  title = "Комментарии",
}: {
  viewer: Viewer;
  type: ThreadType;
  id: string;
  back?: string;
  focus?: string;
  canPin?: boolean;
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
  const unread = viewer.userId
    ? comments.filter((c) => c.unread && c.author_id !== viewer.userId).length
    : 0;
  return (
    <section aria-labelledby="comments" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4">
        <h2 id="comments" className="text-lg">
          {title}
          {comments.length > 0 && `, ${comments.length}`}
        </h2>
        {unread > 0 && (
          <form action={readThreadAction}>
            <input type="hidden" name="type" value={type} />
            <input type="hidden" name="target" value={id} />
            {back && <input type="hidden" name="return_to" value={back} />}
            <PendingButton variant="ghost" className="px-3 text-sm">
              Прочитать новые ({unread})
            </PendingButton>
          </form>
        )}
      </div>
      {comments.length ? (
        <CommentList {...{ comments, viewer, type, id, back }} />
      ) : (
        <p className="text-ink-muted text-sm">Комментариев пока нет.</p>
      )}
      {viewer.canPublish && (
        <CommentForm type={type} id={id} back={back} canPin={canPin} />
      )}
    </section>
  );
}
