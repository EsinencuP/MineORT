import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { EventView } from "@/components/events/event-view";
import { RaidContributions } from "@/components/social/raid-contributions";
import { AboutPosts } from "@/components/social/about-posts";
import { Thread } from "@/components/social/thread";
import { Page } from "@/components/ui/page";
import { discussionsEnabled } from "@/lib/community/discussions";
import { requireFlag } from "@/lib/flags";
import { safeBack } from "@/lib/nav/back";
import { safely } from "@/lib/safe";
import { placeOf } from "@/lib/social/builds";
import {
  attendeesOf,
  calendarEnabled,
  EVENT_ID,
  eventPath,
  eventProject,
  getEvent,
  getEventResults,
  requestsOf,
} from "@/lib/social/events";
import { getViewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";

const OK_TEXTS = {
  created: "Событие создано. Вы записаны как организатор.",
  saved: "Событие сохранено.",
  joined: "Готово, запись принята.",
  left: "Запись отменена.",
  request_accepted: "Игрок записан, мы ему сообщим.",
  request_declined: "Заявка отклонена.",
  waitlist: "Вы в листе ожидания.",
  confirm: "Место подтверждено.",
  leave_waitlist: "Вы вышли из очереди.",
  rescheduled: "Событие перенесено.",
  cancelled: "Событие отменено.",
  results: "Итоги опубликованы.",
  contribution: "Вклад сохранён.",
  comment_deleted: "Комментарий удалён.",
};

// The metadata and the page need the same event: read it once per request.
const loadEvent = cache(async (id: string) => getEvent(await getViewer(), id));

export async function generateMetadata({
  params,
}: PageProps<"/social/calendar/[id]">): Promise<Metadata> {
  const { id } = await params;
  const e = EVENT_ID.test(id) ? await loadEvent(id).catch(() => null) : null;
  return { title: e?.title ?? "Событие" };
}

export default async function EventPage({
  params,
  searchParams,
}: PageProps<"/social/calendar/[id]">) {
  await requireFlag("ff_p1b_social");
  const [{ id }, sp, viewer] = await Promise.all([
    params,
    searchParams,
    getViewer(),
  ]);
  const event = EVENT_ID.test(id) ? await loadEvent(id) : null;
  if (!event) notFound();
  const here = eventPath(id);
  const fromMap = safeBack(sp.back, ["/map"]);
  const [place, project, results, people, requests, raid] = await Promise.all([
    placeOf(event.markerId),
    eventProject(event),
    event.hasResults ? getEventResults(event) : null,
    safely("event people", () => attendeesOf(viewer, event), []),
    safely("event requests", () => requestsOf(viewer, event), []),
    // the tab is there only when there is something in it
    RaidContributions({ event, viewer }),
  ]);
  return (
    <Page
      up={{ label: "События", href: "/social/calendar" }}
      from={fromMap ? { href: fromMap, label: "К карте" } : undefined}
      feedback={sp}
      okTexts={OK_TEXTS}
    >
      <EventView
        event={event}
        viewer={{
          signedIn: !!viewer.userId,
          canPublish: viewer.canPublish,
          organizer: viewer.userId === event.organizerId,
        }}
        advanced={calendarEnabled()}
        place={place}
        project={project}
        results={results}
        people={people}
        requests={requests}
        back={here}
        extra={raid}
        posts={
          <AboutPosts
            viewer={viewer}
            about={{ type: "event", id }}
            path={here}
          />
        }
        comments={
          discussionsEnabled() && (
            <Thread
              viewer={viewer}
              type="event"
              id={id}
              back={here}
              focus={typeof sp.focus === "string" ? sp.focus : undefined}
            />
          )
        }
      />
    </Page>
  );
}
