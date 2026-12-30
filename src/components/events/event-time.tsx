"use client";

import { useBrowserZone, zoneLabel } from "@/components/social/local-time";
import {
  dayIn,
  shortDay,
  weekdayDate,
  weekdayShort,
} from "@/lib/site/calendar";
import { COMMUNITY_TZ } from "@/lib/site/dates";

export const useZone = () => useBrowserZone() ?? COMMUNITY_TZ;

export const clock = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

/** The day of an event as a leaf of a calendar: a large number and the month. */
export function EventLeaf({ iso }: { iso: string }) {
  const [day, month] = shortDay(dayIn(useZone(), iso)).split(" ");
  return (
    <time
      dateTime={iso}
      suppressHydrationWarning
      className="bg-well text-ink-muted rounded-btn grid size-13 shrink-0 place-content-center justify-items-center text-[13px] leading-tight"
    >
      <b className="text-ink text-xl leading-none">{day}</b>
      {month.replace(".", "")}
    </time>
  );
}

/** "Чт, 19:00" */
export function EventHour({ iso }: { iso: string }) {
  const zone = useZone();
  return (
    <span suppressHydrationWarning>
      {capital(weekdayShort(dayIn(zone, iso)))}, {clock(iso, zone)}
    </span>
  );
}

/** "Четверг, 31 декабря, 19:00 — 21:00 (ваше время, UTC+2)" */
export function EventRange({ from, to }: { from: string; to: string }) {
  const browserZone = useBrowserZone();
  const zone = browserZone ?? COMMUNITY_TZ;
  const first = dayIn(zone, from);
  const last = dayIn(zone, to);
  const start = new Date(from);
  return (
    <time
      dateTime={from}
      title={`${start.toISOString().replace("T", " ").slice(0, 16)} UTC`}
      suppressHydrationWarning
    >
      {capital(weekdayDate(first))}, {clock(from, zone)} —{" "}
      {last !== first && `${shortDay(last)}, `}
      {clock(to, zone)}{" "}
      <span className="text-ink-muted text-sm">
        ({zoneLabel(start, browserZone)})
      </span>
    </time>
  );
}
