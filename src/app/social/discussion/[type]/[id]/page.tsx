import Link from "next/link";
import { notFound } from "next/navigation";
import { MuteControl } from "@/components/social/thread-controls";
import { Thread } from "@/components/social/thread";
import { Notice } from "@/components/ui/notice";
import {
  discussionsEnabled,
  threadType,
  threadVisible,
} from "@/lib/community/discussions";
import {
  mutedScopes,
  notificationsEnabled,
} from "@/lib/community/notifications";
import { capsFor, levelInGuild } from "@/lib/guilds/store";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Обсуждение MineOrt" };
export default async function DiscussionPage({
  params,
  searchParams,
}: PageProps<"/social/discussion/[type]/[id]">) {
  if (!discussionsEnabled()) notFound();
  const [{ type, id }, viewer, feedback] = await Promise.all([
    params,
    getViewer(),
    searchParams,
  ]);
  if (!threadType(type)) notFound();
  const focus = typeof feedback.focus === "string" ? feedback.focus : undefined;
  if (!(await threadVisible(viewer, type, id))) notFound();
  const scope = `${type}:${id}`;
  const muted =
    viewer.userId && notificationsEnabled()
      ? await mutedScopes(viewer.userId)
      : null;
  // The database checks the rank again; here it only decides whether to offer the choice.
  const level =
    type === "guild" && viewer.userId
      ? await levelInGuild(id, viewer.userId)
      : null;
  const canPin = level !== null && capsFor(level).isLeader;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 sm:px-8 sm:py-10">
      <Link
        href={
          type === "post"
            ? `/social/post/${id}`
            : type === "event"
              ? `/social/calendar/${id}`
              : type === "project"
                ? `/social/projects/${id}`
                : type === "build"
                  ? `/social/builds/${id}`
                  : type === "marker"
                    ? `/map?m=${id}`
                    : "/players?tab=guilds"
        }
        className="text-brand-700 text-sm underline"
      >
        ← Назад
      </Link>
      <h1 className="text-3xl">
        {type === "guild"
          ? "Доска объявлений"
          : type === "marker"
            ? "Книга гостей"
            : "Обсуждение"}
      </h1>
      <Notice
        error={feedback.error}
        ok={feedback.ok}
        okTexts={{
          reported: "Жалоба отправлена.",
          comment_deleted: "Комментарий удалён.",
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        {muted && (
          <MuteControl
            scope={scope}
            muted={muted.has(scope)}
            back={`/social/discussion/${type}/${id}`}
          />
        )}
      </div>
      <Thread
        viewer={viewer}
        type={type}
        id={id}
        focus={focus}
        canPin={canPin}
        title="Сообщения"
      />
    </div>
  );
}
