"use client";

import { useSyncExternalStore } from "react";
import { COMMUNITY_TZ } from "@/lib/site/dates";

const subscribe = () => () => {};
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The time zone of the browser; null until it is known, that is in the page the server sends. */
export const useBrowserZone = () =>
  useSyncExternalStore<string | null>(subscribe, zone, () => null);

/** "ваше время, UTC+2" */
export function zoneLabel(d: Date, browserTz: string | null) {
  const part = new Intl.DateTimeFormat("en", {
    timeZone: browserTz ?? COMMUNITY_TZ,
    timeZoneName: "shortOffset",
  })
    .formatToParts(d)
    .find((p) => p.type === "timeZoneName")?.value;
  return `${browserTz ? "ваше время" : "время сообщества"}, ${(part ?? "GMT").replace("GMT", "UTC")}`;
}

/**
 * Event time as the viewer's browser sees it, with the offset spelled out; the UTC value is in the
 * tooltip. Until the browser zone is known (server render) it shows the community time.
 */
export function LocalTime({
  iso,
  className = "",
  short = false,
}: {
  iso: string;
  className?: string;
  /** For lists: no day of the week and no name of the zone (the tooltip has the exact time). */
  short?: boolean;
}) {
  const browserTz = useBrowserZone();
  const d = new Date(iso);
  const text = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: short ? "short" : "long",
    weekday: short ? undefined : "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: browserTz ?? COMMUNITY_TZ,
  }).format(d);
  return (
    <time
      dateTime={iso}
      title={`${d.toISOString().replace("T", " ").slice(0, 16)} UTC`}
      className={className}
      suppressHydrationWarning
    >
      {text}
      {!short && (
        <span className="text-ink-muted"> ({zoneLabel(d, browserTz)})</span>
      )}
    </time>
  );
}
