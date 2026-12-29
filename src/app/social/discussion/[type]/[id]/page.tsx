import { notFound } from "next/navigation";
import { MuteControl } from "@/components/social/thread-controls";
import { Thread } from "@/components/social/thread";
import { Page, PageTitle } from "@/components/ui/page";
import {
  discussionsEnabled,
  threadType,
  threadVisible,
  type ThreadType,
} from "@/lib/community/discussions";
import {
  mutedScopes,
  notificationsEnabled,
} from "@/lib/community/notifications";
import { capsFor, levelInGuild } from "@/lib/guilds/store";
import { getViewer } from "@/lib/social/viewer";

export const metadata = { title: "Обсуждение MineOrt" };
const ABOUT: Record<
  ThreadType,
  { title: string; label: string; href: (id: string) => string }
> = {
  post: {
    title: "Обсуждение",
    label: "Публикация",
    href: (id) => `/social/post/${id}`,
  },
  event: {
    title: "Обсуждение",
    label: "Событие",
    href: (id) => `/social/calendar/${id}`,
  },
  project: {
    title: "Обсуждение",
    label: "Проект",
    href: (id) => `/social/projects/${id}`,
  },
  build: {
    title: "Обсуждение",
    label: "Постройка",
    href: (id) => `/social/builds/${id}`,
  },
  marker: {
    title: "Книга гостей",
    label: "Место на карте",
    href: (id) => `/map?m=${id}`,
  },
  guild: {
    title: "Доска объявлений",
    label: "Гильдии",
    href: () => "/players?tab=guilds",
  },
};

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
  const about = ABOUT[type];
  return (
    <Page
      narrow
      crumbs={[
        { label: about.label, href: about.href(id) },
        { label: about.title },
      ]}
      feedback={feedback}
      okTexts={{
        reported: "Жалоба отправлена.",
        comment_deleted: "Комментарий удалён.",
      }}
    >
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <PageTitle>{about.title}</PageTitle>
        {muted && (
          <MuteControl
            scope={scope}
            muted={muted.has(scope)}
            back={`/social/discussion/${type}/${id}`}
          />
        )}
      </header>
      <Thread
        viewer={viewer}
        type={type}
        id={id}
        focus={focus}
        canPin={canPin}
        title="Сообщения"
      />
    </Page>
  );
}
