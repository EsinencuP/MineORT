import type { Metadata } from "next";
import Link from "next/link";
import {
  EventCalendar,
  type CalendarEvent,
} from "@/components/events/calendar";
import { EventTile } from "@/components/events/event-tile";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { EmptyState, ErrorState } from "@/components/ui/states";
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
  weekOf,
  weekTitle,
} from "@/lib/site/calendar";
import { COMMUNITY_TZ } from "@/lib/site/dates";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "События" };

const VIEWS = { month: "Месяц", week: "Неделя", list: "Список" } as const;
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

const arrow =
  "hover:bg-well rounded-btn inline-flex size-11 items-center justify-center text-lg";

export default async function CalendarPage({
  searchParams,
}: PageProps<"/social/calendar">) {
  await requireFlag("ff_p1b_social");
  const [sp, viewer] = await Promise.all([searchParams, getViewer()]);
  const advanced = calendarEnabled();
  const view: View =
    sp.view === "week" || sp.view === "list" ? sp.view : "month";
  const today = dayIn(COMMUNITY_TZ);
  const day = isDay(sp.d) ? sp.d : today;
  const board = view !== "list";
  const days = view === "week" ? weekOf(day) : monthGrid(day);

  const closed = !advanced && viewer.cls === "guest";
  const data = closed
    ? null
    : await safely(
        "events",
        async () => {
          const [shown, upcoming, past] = await Promise.all([
            // a day more on both sides: the reader's zone can be ahead or behind
            board
              ? listEventsBetween(
                  viewer,
                  new Date(shiftDays(days[0], -1)),
                  new Date(shiftDays(days.at(-1)!, 2)),
                )
              : [],
            view === "week" ? [] : listUpcoming(viewer, board ? 4 : 50),
            view === "week" ? [] : listPast(viewer, board ? 1 : 12),
          ]);
          return { shown: shown.map(forCalendar), upcoming, past };
        },
        null,
      );
  const step = (n: number) =>
    href(view, view === "week" ? shiftDays(day, n * 7) : shiftMonth(day, n));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] leading-tight">
          События
        </h1>
        {viewer.canPublish && (
          <ButtonLink href="/social/calendar/new">Создать событие</ButtonLink>
        )}
      </header>
      <nav aria-label="Вид календаря" className="my-5 flex flex-wrap gap-2">
        {Object.entries(VIEWS).map(([id, name]) => (
          <Link
            key={id}
            href={href(id as View, isDay(sp.d) ? day : undefined)}
            aria-current={view === id ? "page" : undefined}
            className="border-line hover:bg-well aria-[current]:border-brand-500 aria-[current]:bg-ok-bg rounded-btn inline-flex min-h-11 items-center border px-4 font-medium"
          >
            {name}
          </Link>
        ))}
      </nav>
      <div className="mb-4 empty:hidden">
        <Notice error={sp.error} ok={sp.ok} />
      </div>

      {closed ? (
        <Card className="flex flex-col items-start gap-3">
          <p>Календарь виден вошедшим игрокам.</p>
          <ButtonLink href="/login">Войти через Telegram</ButtonLink>
        </Card>
      ) : !data ? (
        <ErrorState
          title="Не удалось загрузить события"
          description="Обновите страницу через минуту."
        />
      ) : (
        <div
          className={
            view === "month"
              ? "grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]"
              : "grid gap-7"
          }
        >
          {board && (
            <Card className="min-w-0 p-3 sm:p-4">
              <div className="mb-3 flex items-center gap-1">
                <Link
                  href={step(-1)}
                  aria-label={
                    view === "week" ? "Предыдущая неделя" : "Предыдущий месяц"
                  }
                  className={arrow}
                >
                  ←
                </Link>
                <h2 className="min-w-0 flex-1 text-center text-lg">
                  {view === "week" ? weekTitle(day) : monthTitle(day)}
                </h2>
                {!days.includes(today) ||
                (view === "month" && today.slice(0, 7) !== day.slice(0, 7)) ? (
                  <Link
                    href={href(view)}
                    className="hover:bg-well rounded-btn inline-flex min-h-11 items-center px-3"
                  >
                    Сегодня
                  </Link>
                ) : null}
                <Link
                  href={step(1)}
                  aria-label={
                    view === "week" ? "Следующая неделя" : "Следующий месяц"
                  }
                  className={arrow}
                >
                  →
                </Link>
              </div>
              <EventCalendar
                key={`${view}:${day}`}
                view={view}
                day={day}
                events={data.shown}
                canCreate={viewer.canPublish}
              />
            </Card>
          )}
          {view !== "week" && (
            <div className="grid min-w-0 gap-4">
              {data.upcoming.length === 0 ? (
                <EmptyState
                  title="Впереди событий нет"
                  description={
                    viewer.canPublish
                      ? "Создайте первое: соберите игроков на стройку, поход или конкурс."
                      : "Как только появятся, они будут здесь."
                  }
                />
              ) : (
                <section aria-labelledby="ahead">
                  <h2 id="ahead" className="mb-3 text-lg">
                    Впереди
                  </h2>
                  <ul className={`grid gap-3 ${board ? "" : "sm:grid-cols-2"}`}>
                    {data.upcoming.map((e) => (
                      <li key={e.id}>
                        <EventTile event={e} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {data.past.length > 0 && (
                <section aria-labelledby="past">
                  <h2 id="past" className="mb-3 text-lg">
                    {board ? "Прошло недавно" : "Прошли"}
                  </h2>
                  <ul className={`grid gap-3 ${board ? "" : "sm:grid-cols-2"}`}>
                    {data.past.map((e) => (
                      <li key={e.id}>
                        <EventTile event={e} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      )}
      {advanced && viewer.userId && (
        <p className="mt-6">
          <Link
            href="/dashboard/calendar"
            className="text-ink-muted inline-flex min-h-11 items-center underline underline-offset-4"
          >
            Мои события в календаре телефона
          </Link>
        </p>
      )}
    </div>
  );
}
