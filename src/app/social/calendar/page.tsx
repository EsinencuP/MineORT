import type { Metadata } from "next";
import Link from "next/link";
import {
  EventCalendar,
  type CalendarEvent,
} from "@/components/events/calendar";
import { EventTile } from "@/components/events/event-tile";
import { ButtonLink } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Page, PageHead } from "@/components/ui/page";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { TabLinks } from "@/components/ui/tab-links";
import { requireFlag } from "@/lib/flags";
import { safely } from "@/lib/safe";
import { eventState } from "@/lib/social/event-rules";
import {
  calendarEnabled,
  listEventsBetween,
  listPast,
  listUpcoming,
  type EventView,
} from "@/lib/social/events";
import { getViewer } from "@/lib/social/viewer";
import {
  dayIn,
  isDay,
  monthGrid,
  monthTitle,
  shiftDays,
  shiftMonth,
} from "@/lib/site/calendar";
import { COMMUNITY_TZ } from "@/lib/site/dates";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "События" };

const VIEWS = { month: "Месяц", list: "Все предстоящие", past: "Прошедшие" };
type View = keyof typeof VIEWS;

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

const href = (view: View, day?: string) => {
  const q = new URLSearchParams();
  if (view !== "month") q.set("view", view);
  if (day) q.set("d", day);
  return `/social/calendar${q.size ? `?${q}` : ""}`;
};

const arrow = buttonClass("ghost", "size-11 px-0!");

function Tiles({ events, wide }: { events: EventView[]; wide?: boolean }) {
  return (
    <ul className={`grid gap-3 ${wide ? "sm:grid-cols-2 lg:grid-cols-3" : ""}`}>
      {events.map((e) => (
        <li key={e.id}>
          <EventTile event={e} />
        </li>
      ))}
    </ul>
  );
}

export default async function CalendarPage({
  searchParams,
}: PageProps<"/social/calendar">) {
  await requireFlag("ff_p1b_social");
  const [sp, viewer] = await Promise.all([searchParams, getViewer()]);
  const advanced = calendarEnabled();
  const view: View =
    sp.view === "list" || sp.view === "past" ? sp.view : "month";
  const today = dayIn(COMMUNITY_TZ);
  const day = isDay(sp.d) ? sp.d : today;
  const days = monthGrid(day);

  const closed = !advanced && viewer.cls === "guest";
  const data = closed
    ? null
    : await safely(
        "events",
        async () => {
          const [shown, events] = await Promise.all([
            // a day more on both sides: the reader's zone can be ahead or behind
            view === "month"
              ? listEventsBetween(
                  viewer,
                  new Date(shiftDays(days[0], -1)),
                  new Date(shiftDays(days.at(-1)!, 2)),
                )
              : [],
            view === "past"
              ? listPast(viewer, 30)
              : listUpcoming(viewer, view === "month" ? 4 : 50),
          ]);
          return { shown: shown.map(forCalendar), events };
        },
        null,
      );
  const empty = (
    <EmptyState
      title={view === "past" ? "Событий ещё не было" : "Впереди событий нет"}
      description={
        viewer.canPublish
          ? "Соберите игроков на стройку, поход или конкурс."
          : "Как только появятся, они будут здесь."
      }
    />
  );

  return (
    <Page feedback={sp}>
      <PageHead
        title="События"
        action={
          viewer.canPublish && (
            <ButtonLink href="/social/calendar/new">Новое событие</ButtonLink>
          )
        }
      />
      {closed ? (
        <EmptyState
          title="Календарь видят вошедшие игроки"
          action={<ButtonLink href="/login">Войти через Telegram</ButtonLink>}
        />
      ) : (
        <>
          <TabLinks
            label="Какие события"
            className="mb-5"
            items={Object.entries(VIEWS).map(([id, label]) => ({
              label,
              href: href(id as View),
              current: view === id,
            }))}
          />
          {!data ? (
            <ErrorState
              title="Не удалось загрузить события"
              description="Обновите страницу через минуту."
            />
          ) : view !== "month" ? (
            data.events.length ? (
              <Tiles events={data.events} wide />
            ) : (
              empty
            )
          ) : (
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
              <Card className="min-w-0 p-3 max-lg:order-2 sm:p-4">
                <div className="mb-2 flex items-center gap-1">
                  <Link
                    href={href(view, shiftMonth(day, -1))}
                    aria-label="Предыдущий месяц"
                    className={arrow}
                  >
                    <Icon name="chevron-left" />
                  </Link>
                  <h2 className="min-w-0 flex-1 text-center">
                    {monthTitle(day)}
                  </h2>
                  {today.slice(0, 7) !== day.slice(0, 7) && (
                    <Link href={href(view)} className={buttonClass("ghost")}>
                      Сегодня
                    </Link>
                  )}
                  <Link
                    href={href(view, shiftMonth(day, 1))}
                    aria-label="Следующий месяц"
                    className={arrow}
                  >
                    <Icon name="chevron-right" />
                  </Link>
                </div>
                <EventCalendar
                  key={day}
                  day={day}
                  events={data.shown}
                  canCreate={viewer.canPublish}
                />
              </Card>
              <section aria-labelledby="ahead" className="min-w-0">
                <h2 id="ahead" className="mb-3">
                  Впереди
                </h2>
                {data.events.length ? <Tiles events={data.events} /> : empty}
                {advanced && viewer.userId && (
                  <Link
                    href="/dashboard/calendar"
                    className="text-brand-700 mt-2 inline-flex min-h-11 items-center gap-2 font-semibold"
                  >
                    <Icon name="link" />
                    Календарь в телефоне
                  </Link>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </Page>
  );
}
