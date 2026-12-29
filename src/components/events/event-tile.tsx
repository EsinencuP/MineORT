import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { eventState } from "@/lib/social/event-rules";
import type { EventView } from "@/lib/social/events";
import { plural } from "@/lib/site/plural";
import { EventHour, EventLeaf } from "./event-time";

export const crowd = (e: Pick<EventView, "seatsLimit" | "attendees">) =>
  e.seatsLimit !== null
    ? `${e.attendees} из ${plural(e.seatsLimit, "места", "мест", "мест")}`
    : plural(e.attendees, "участник", "участника", "участников");

/** An event in a list: the day, the name and what the reader can do about it. */
export function EventTile({ event: e }: { event: EventView }) {
  const state = eventState(e);
  // an open sign-up and an ordinary end are what everyone expects: no label for them
  const usual =
    (state.tone === "ok" && !e.joined) ||
    (e.past && !e.hasResults && !e.cancelled);
  return (
    <Link
      href={`/social/calendar/${e.id}`}
      data-event-id={e.id}
      className="border-line bg-surface hover:border-brand-600 rounded-card flex h-full gap-4 border p-4"
    >
      <EventLeaf iso={e.startsAt} />
      <span className="min-w-0 flex-1">
        <b
          className={`block font-semibold break-words ${e.cancelled ? "line-through" : ""}`}
        >
          {e.title}
        </b>
        <span className="text-ink-muted block text-sm">
          <EventHour iso={e.startsAt} />. {crowd(e)}
        </span>
        {!usual && (
          <span className="mt-1.5 block">
            <StatusBadge tone={state.tone}>{state.text}</StatusBadge>
          </span>
        )}
      </span>
    </Link>
  );
}
