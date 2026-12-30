import type { Metadata } from "next";
import type { CalendarEvent } from "@/components/events/calendar";
import {
  isShow,
  plansHref,
  PlansView,
  type Show,
} from "@/components/plans/plans-view";
import { ButtonLink } from "@/components/ui/button";
import { Page } from "@/components/ui/page";
import { Pager } from "@/components/ui/pager";
import { isEnabled, requireFlag } from "@/lib/flags";
import { listProjects, type ProjectFilter } from "@/lib/projects/store";
import { safely } from "@/lib/safe";
import { dayIn, isDay, monthGrid, shiftDays } from "@/lib/site/calendar";
import { COMMUNITY_TZ } from "@/lib/site/dates";
import { eventState } from "@/lib/social/event-rules";
import {
  calendarEnabled,
  listEventsBetween,
  listJoinedEvents,
  listPast,
  listUpcoming,
  type EventView,
} from "@/lib/social/events";
import { getViewer, type Viewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Планы" };

const OK_TEXTS = { cancelled: "Проект закрыт." };
/** So many events stand before the projects when both are shown. */
const NEAREST = 6;

/** Only what the calendar draws goes to the browser. */
const forCalendar = (e: EventView): CalendarEvent => ({
  id: e.id,
  title: e.title,
  startsAt: e.startsAt,
  endsAt: e.endsAt,
  place: e.place,
  category: e.category,
  joined: e.joined,
  cancelled: e.cancelled,
  past: e.past,
  state: eventState(e).text,
});

async function eventsFor(show: Show, viewer: Viewer) {
  if (show === "projects") return [];
  if (show === "done") return listPast(viewer, 30);
  if (show === "mine")
    return (await listJoinedEvents(viewer.userId!)).filter(
      (e) => !e.past && !e.cancelled,
    );
  return listUpcoming(viewer, show === "all" ? NEAREST + 1 : 50);
}

const PROJECTS: Record<Show, ProjectFilter | null> = {
  all: { stage: "open" },
  events: null,
  projects: { stage: "open" },
  mine: { mine: true },
  done: { stage: "done" },
};

/** Events and projects in one place: a plan has its day, or goes on until it is done. */
export default async function PlansPage({
  searchParams,
}: PageProps<"/social/calendar">) {
  await requireFlag("ff_p1a");
  const [sp, viewer] = await Promise.all([searchParams, getViewer()]);
  const withEvents = isEnabled("ff_p1b_social");
  const shows: Show[] = [
    ...(withEvents ? (["all", "events"] as const) : []),
    "projects",
    ...(viewer.userId ? (["mine"] as const) : []),
    "done",
  ];
  const show = isShow(sp.show) && shows.includes(sp.show) ? sp.show : shows[0];
  const page = Math.max(0, Number.parseInt(String(sp.p ?? "0"), 10) || 0);
  const advanced = calendarEnabled();
  // the plain calendar of the first wave is for those who have signed in
  const closed = withEvents && !advanced && viewer.cls === "guest";
  const readable = withEvents && !closed;
  const today = dayIn(COMMUNITY_TZ);
  const day = isDay(sp.d) ? sp.d : today;
  const days = monthGrid(day);
  const filter = PROJECTS[show];

  const [month, events, found] = await Promise.all([
    readable
      ? safely(
          "calendar",
          () =>
            // a day more on both sides: the reader's zone can be ahead or behind
            listEventsBetween(
              viewer,
              new Date(shiftDays(days[0], -1)),
              new Date(shiftDays(days.at(-1)!, 2)),
            ),
          [],
        )
      : [],
    readable ? safely("events", () => eventsFor(show, viewer), null) : [],
    filter
      ? safely(
          "projects",
          () => listProjects(viewer, { ...filter, page }),
          null,
        )
      : { projects: [], hasMore: false },
  ]);
  const anchor = day.slice(0, 7) === today.slice(0, 7) ? null : day;
  const moreEvents = show === "all" && (events?.length ?? 0) > NEAREST;

  return (
    <Page feedback={sp} okTexts={OK_TEXTS} wide>
      <PlansView
        show={show}
        shows={shows}
        calendar={
          readable
            ? {
                day,
                today,
                events: month.map(forCalendar),
                toPhone: advanced && !!viewer.userId,
              }
            : null
        }
        closed={closed}
        guest={viewer.cls === "guest"}
        events={moreEvents ? events!.slice(0, NEAREST) : events}
        projects={found && found.projects}
        canCreate={viewer.canPublish}
        createHref={
          withEvents ? "/social/calendar/new" : "/social/projects/new"
        }
        more={
          show === "all" ? (
            (moreEvents || found?.hasMore) && (
              <div className="flex flex-wrap gap-2">
                {moreEvents && (
                  <ButtonLink
                    href={plansHref("events", anchor)}
                    variant="secondary"
                  >
                    Все события
                  </ButtonLink>
                )}
                {found?.hasMore && (
                  <ButtonLink
                    href={plansHref("projects", anchor)}
                    variant="secondary"
                  >
                    Все проекты
                  </ButtonLink>
                )}
              </div>
            )
          ) : (
            <Pager
              newer={page > 0 && plansHref(show, anchor, page - 1)}
              older={found?.hasMore && plansHref(show, anchor, page + 1)}
            />
          )
        }
      />
    </Page>
  );
}
