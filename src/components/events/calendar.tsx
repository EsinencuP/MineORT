"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "@/components/ui/button-styles";
import { Icon } from "@/components/ui/icon";
import { Dialog } from "@/components/ui/menu";
import {
  EVENT_CATEGORIES,
  EVENT_TONE,
  type EventCategory,
} from "@/lib/social/event-rules";
import {
  dayIn,
  dayText,
  monthGrid,
  weekdayDate,
  weekdayShort,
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

const MAX_IN_CELL = 2;

const href = (e: CalendarEvent) => `/social/calendar/${e.id}`;
const TINTS = {
  ok: "bg-ok-bg text-ok",
  warn: "bg-warn-bg text-warn",
  info: "bg-info-bg text-info",
  danger: "bg-danger-bg text-danger",
  neutral: "bg-well text-ink",
};
const tint = (e: CalendarEvent) =>
  `${TINTS[EVENT_TONE[e.category]]} hover:outline-current`;
const mine = (e: CalendarEvent) => e.joined && !e.cancelled;
const worn = (e: CalendarEvent) =>
  e.cancelled ? "line-through opacity-70" : e.past ? "opacity-70" : "";
const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/**
 * The month around a day. Days are those of the reader's own time zone, so an event late in the
 * evening stands where the reader's calendar has it. A press on a day opens everything in it.
 */
export function EventCalendar({
  day: anchor,
  events,
  canCreate,
}: {
  day: string;
  events: CalendarEvent[];
  canCreate: boolean;
}) {
  const zone = useZone();
  const [open, setOpen] = useState<string | null>(null);
  const today = dayIn(zone);
  const on = (day: string) =>
    events.filter((e) => dayIn(zone, e.startsAt) === day);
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
                className="text-ink-muted p-1.5 text-center text-sm font-medium"
              >
                {weekdayShort(day)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: days.length / 7 }, (_, row) => (
            <tr
              key={row}
              // on a phone the weeks behind only push the list away
              className={
                month === today.slice(0, 7) && days[row * 7 + 6] < today
                  ? "max-sm:hidden"
                  : undefined
              }
              suppressHydrationWarning
            >
              {days.slice(row * 7, row * 7 + 7).map((day) => {
                const list = on(day);
                return (
                  <td
                    key={day}
                    aria-current={day === today ? "date" : undefined}
                    suppressHydrationWarning
                    className="border-line relative h-12 border p-0.5 align-top sm:h-24"
                  >
                    {/* the whole cell is the button, the events lie on top of it */}
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      aria-label={`${dayText(day)}, ${list.length ? plural(list.length, "событие", "события", "событий") : "событий нет"}`}
                      onClick={() => setOpen(day)}
                      className="hover:bg-well/60 absolute inset-0 flex items-start p-1"
                    >
                      <span
                        className={`rounded-chip inline-flex h-7 min-w-7 items-center justify-center px-1 text-sm tabular-nums ${
                          day === today
                            ? "bg-brand-600 text-on-brand font-bold"
                            : day < today || !day.startsWith(month)
                              ? "text-ink-muted"
                              : "font-semibold"
                        }`}
                      >
                        {Number(day.slice(8))}
                      </span>
                    </button>
                    {list.length > 0 && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-1 bottom-1 flex gap-0.5 sm:hidden"
                      >
                        {list.slice(0, 3).map((e) => (
                          <i
                            key={e.id}
                            className={`h-1.5 flex-1 rounded-full ${mine(e) ? "bg-brand-600" : "bg-edge"}`}
                          />
                        ))}
                      </span>
                    )}
                    <ul className="pointer-events-none relative mt-7 hidden grid-cols-[minmax(0,1fr)] gap-1 sm:grid">
                      {list
                        .slice(
                          0,
                          list.length > MAX_IN_CELL
                            ? MAX_IN_CELL - 1
                            : MAX_IN_CELL,
                        )
                        .map((e) => (
                          <li key={e.id}>
                            <Link
                              href={href(e)}
                              title={`${clock(e.startsAt, zone)} ${e.title}`}
                              className={`rounded-chip pointer-events-auto block px-1.5 py-1 text-[13px] leading-tight font-medium outline outline-transparent ${tint(e)} ${worn(e)}`}
                            >
                              <span
                                className={`hyphens-auto ${list.length > 1 ? "line-clamp-2" : "line-clamp-3"}`}
                              >
                                {mine(e) && (
                                  <Icon
                                    name="check"
                                    size={14}
                                    className="mr-0.5 inline align-[-2px]"
                                  />
                                )}
                                {e.title}
                              </span>
                            </Link>
                          </li>
                        ))}
                      {list.length > MAX_IN_CELL && (
                        <li className="px-1.5 text-[13px]">
                          Ещё {list.length - MAX_IN_CELL + 1}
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
        <Dialog
          title={capital(weekdayDate(open))}
          onClose={() => setOpen(null)}
        >
          {on(open).length === 0 && (
            <p className="text-ink-muted">В этот день событий нет.</p>
          )}
          <ul className="grid gap-2">
            {on(open).map((e) => (
              <li key={e.id}>
                <Link
                  href={href(e)}
                  className={`rounded-btn flex min-h-11 items-start gap-3 px-3 py-2 outline outline-transparent ${tint(e)}`}
                >
                  <span className="w-12 shrink-0 tabular-nums">
                    {clock(e.startsAt, zone)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <b className={`font-semibold break-words ${worn(e)}`}>
                      {e.title}
                    </b>
                    <span className="block text-sm">
                      {EVENT_CATEGORIES[e.category]}. {e.state}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {canCreate && open >= today && (
            <Link
              href={`/social/calendar/new?date=${open}`}
              className={buttonClass("secondary", "mt-4 w-full")}
            >
              <Icon name="plus" />
              Событие в этот день
            </Link>
          )}
        </Dialog>
      )}
    </>
  );
}
