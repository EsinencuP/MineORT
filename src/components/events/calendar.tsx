"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { EVENT_CATEGORIES, type EventCategory } from "@/lib/social/event-rules";
import {
  dayIn,
  dayText,
  monthGrid,
  weekdayDate,
  weekdayShort,
  weekOf,
} from "@/lib/site/calendar";
import { plural } from "@/lib/site/plural";
import { clock, useZone } from "./event-time";

export type CalendarEvent = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  place: string;
  category: EventCategory;
  joined: boolean;
  cancelled: boolean;
  past: boolean;
  /** What the reader can do about it, in words. */
  state: string;
};

const COLOR: Record<EventCategory, string> = {
  build: "bg-bark",
  meetup: "bg-info",
  contest: "bg-gold",
  other: "bg-ink-muted",
};
const EDGE: Record<EventCategory, string> = {
  build: "border-bark",
  meetup: "border-info",
  contest: "border-gold",
  other: "border-ink-muted",
};
const MAX_IN_CELL = 3;

const href = (e: CalendarEvent) => `/social/calendar/${e.id}`;
const tint = (e: CalendarEvent) =>
  e.joined && !e.cancelled
    ? "bg-ok-bg hover:outline-ok"
    : "bg-well hover:outline-ink-muted";
const worn = (e: CalendarEvent) =>
  e.cancelled ? "line-through opacity-70" : e.past ? "opacity-70" : "";

/** Events of one day in full: what a cell of the month has no room for. */
function DayList({
  day,
  events,
  zone,
  add,
  children,
}: {
  day: string;
  events: CalendarEvent[];
  zone: string;
  add: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={weekdayDate(day)}
      className="border-line mt-4 border-t pt-4"
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-base first-letter:uppercase">{weekdayDate(day)}</h3>
        {children}
      </div>
      {events.length === 0 && (
        <p className="text-ink-muted">В этот день событий нет.</p>
      )}
      <ul className="grid gap-2">
        {events.map((e) => (
          <li key={e.id}>
            <Link
              href={href(e)}
              className={`rounded-btn flex min-h-11 items-start gap-3 px-3 py-2 outline outline-transparent ${tint(e)}`}
            >
              <span
                aria-hidden="true"
                className={`mt-1.5 size-2.5 shrink-0 ${COLOR[e.category]}`}
              />
              <span className="w-12 shrink-0">{clock(e.startsAt, zone)}</span>
              <span className="min-w-0 flex-1">
                <b className={`font-semibold break-words ${worn(e)}`}>
                  {e.title}
                </b>
                <span className="text-ink-muted block text-sm">
                  {EVENT_CATEGORIES[e.category]} · {e.state}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {add}
    </section>
  );
}

/**
 * The month or the week around a day. Days are those of the reader's own time zone, so an event
 * late in the evening stands where the reader's calendar has it.
 */
export function EventCalendar({
  view,
  day: anchor,
  events,
  canCreate,
}: {
  view: "month" | "week";
  day: string;
  events: CalendarEvent[];
  canCreate: boolean;
}) {
  const zone = useZone();
  const [open, setOpen] = useState<string | null>(null);
  const today = dayIn(zone);
  const on = (day: string) =>
    events.filter((e) => dayIn(zone, e.startsAt) === day);
  const add = (day: string, className: string, text: ReactNode) =>
    canCreate &&
    day >= today && (
      <Link
        href={`/social/calendar/new?date=${day}`}
        aria-label={`Создать событие ${dayText(day)}`}
        className={className}
      >
        {text}
      </Link>
    );
  const legend = (
    <p className="text-ink-muted mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {Object.entries(EVENT_CATEGORIES).map(([id, name]) => (
        <span key={id} className="inline-flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`size-2.5 ${COLOR[id as EventCategory]}`}
          />
          {name}
        </span>
      ))}
      <span>
        Зелёным отмечены события, на которые вы записаны. Время вашего пояса.
      </span>
    </p>
  );

  if (view === "week")
    return (
      <>
        <ol
          suppressHydrationWarning
          className="border-line lg:divide-line grid border-t lg:grid-cols-7 lg:divide-x lg:border-x lg:border-b"
        >
          {weekOf(anchor).map((day) => (
            <li
              key={day}
              className="border-line flex min-w-0 flex-col gap-2 border-b py-3 lg:min-h-72 lg:border-b-0 lg:p-2"
            >
              <p
                aria-current={day === today ? "date" : undefined}
                className={`text-sm first-letter:uppercase ${
                  day === today
                    ? "text-ok font-bold"
                    : day < today
                      ? "text-ink-muted"
                      : "font-semibold"
                }`}
              >
                {weekdayShort(day)}, {dayText(day)}
              </p>
              {on(day).map((e) => (
                <Link
                  key={e.id}
                  href={href(e)}
                  className={`rounded-btn block px-2.5 py-2 text-sm outline outline-transparent ${tint(e)}`}
                >
                  <span className="text-ink-muted flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`size-2.5 shrink-0 ${COLOR[e.category]}`}
                    />
                    {clock(e.startsAt, zone)}–{clock(e.endsAt, zone)}
                  </span>
                  <b className={`block font-semibold break-words ${worn(e)}`}>
                    {e.title}
                  </b>
                  {e.place && (
                    <span className="text-ink-muted block break-words">
                      {e.place}
                    </span>
                  )}
                  <span className="block">{e.state}</span>
                </Link>
              ))}
              {add(
                day,
                "text-ink-muted hover:bg-well hover:text-ink rounded-btn mt-auto inline-flex min-h-11 items-center px-2.5 text-sm",
                "+ Создать",
              )}
            </li>
          ))}
        </ol>
        {legend}
      </>
    );

  const days = monthGrid(anchor);
  const month = anchor.slice(0, 7);
  return (
    <>
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            {days.slice(0, 7).map((day) => (
              <th
                key={day}
                scope="col"
                className="text-ink-muted p-2 text-center text-sm font-medium"
              >
                {weekdayShort(day)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: days.length / 7 }, (_, row) => (
            <tr key={row}>
              {days.slice(row * 7, row * 7 + 7).map((day) => {
                const list = on(day);
                const mine = list.some((e) => e.joined && !e.cancelled);
                return (
                  <td
                    key={day}
                    aria-current={day === today ? "date" : undefined}
                    suppressHydrationWarning
                    className={`group border-line relative h-15 border p-1 align-top sm:h-27 ${
                      day === today
                        ? "outline-brand-500 outline-2 -outline-offset-2"
                        : ""
                    } ${mine ? "max-sm:bg-ok-bg" : list.length ? "max-sm:bg-well" : ""}`}
                  >
                    <span className="flex items-center justify-between">
                      <button
                        type="button"
                        aria-expanded={open === day}
                        aria-label={`${dayText(day)}, ${list.length ? plural(list.length, "событие", "события", "событий") : "событий нет"}`}
                        onClick={() => setOpen(open === day ? null : day)}
                        className={`rounded-btn hover:bg-well inline-flex size-7 items-center justify-center text-sm max-sm:absolute max-sm:inset-0 max-sm:size-auto max-sm:items-start max-sm:justify-start max-sm:p-2 ${
                          day < today || !day.startsWith(month)
                            ? "text-ink-muted"
                            : "font-semibold"
                        }`}
                      >
                        {Number(day.slice(8))}
                      </button>
                      {add(
                        day,
                        "text-ink-muted hover:bg-well hover:text-ink rounded-btn hidden size-7 items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 sm:inline-flex",
                        "+",
                      )}
                    </span>
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute bottom-2 left-2 flex gap-1 sm:hidden"
                    >
                      {list.slice(0, MAX_IN_CELL).map((e) => (
                        <span
                          key={e.id}
                          className={`size-2 ${COLOR[e.category]}`}
                        />
                      ))}
                    </span>
                    <ul className="mt-1 hidden grid-cols-[minmax(0,1fr)] gap-1 sm:grid">
                      {list.slice(0, MAX_IN_CELL).map((e) => (
                        <li key={e.id}>
                          <Link
                            href={href(e)}
                            title={`${clock(e.startsAt, zone)} ${e.title}`}
                            className={`block rounded-sm border-l-4 py-1 pr-1 pl-1.5 text-[13px] leading-tight outline outline-transparent ${EDGE[e.category]} ${tint(e)}`}
                          >
                            <span
                              className={`line-clamp-2 break-words hyphens-auto ${worn(e)}`}
                            >
                              {e.title}
                            </span>
                          </Link>
                        </li>
                      ))}
                      {list.length > MAX_IN_CELL && (
                        <li>
                          <button
                            type="button"
                            onClick={() => setOpen(day)}
                            className="text-ink-muted hover:text-ink px-1.5 text-[13px]"
                          >
                            ещё {list.length - MAX_IN_CELL}
                          </button>
                        </li>
                      )}
                    </ul>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {open && (
        <DayList
          day={open}
          events={on(open)}
          zone={zone}
          add={add(
            open,
            "mt-3 inline-flex min-h-11 items-center underline underline-offset-4",
            "Создать событие в этот день",
          )}
        >
          <button
            type="button"
            onClick={() => setOpen(null)}
            className="text-ink-muted hover:bg-well rounded-btn min-h-11 px-3 text-sm"
          >
            Закрыть
          </button>
        </DayList>
      )}
      {legend}
    </>
  );
}
