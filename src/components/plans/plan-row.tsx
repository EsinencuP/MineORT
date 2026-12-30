import Link from "next/link";
import { EventHour, EventLeaf } from "@/components/events/event-time";
import { Icon } from "@/components/ui/icon";
import { ProgressBar } from "@/components/ui/progress-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import { withBack } from "@/lib/nav/back";
import {
  EVENT_CATEGORIES,
  EVENT_TONE,
  eventState,
} from "@/lib/social/event-rules";
import type { EventView } from "@/lib/social/events";
import { plural } from "@/lib/site/plural";

/** One line of any list of plans: it runs to the edges of its frame. */
export const PLAN_ROW =
  "hover:bg-well flex min-h-18 items-center gap-3.5 px-4 py-3";

export const crowd = (e: Pick<EventView, "seatsLimit" | "attendees">) =>
  e.seatsLimit !== null
    ? `${e.attendees} из ${plural(e.seatsLimit, "места", "мест", "мест")}`
    : plural(e.attendees, "участник", "участника", "участников");

/** What the reader must know beside the hour; an open sign-up and an ordinary end go without words. */
function remark(e: EventView) {
  const { tone, text } = eventState(e);
  const usual =
    (tone === "ok" && !e.joined) || (e.past && !e.hasResults && !e.cancelled);
  return usual ? null : text[0].toLowerCase() + text.slice(1);
}

/** A plan that has its day: the day, the name, the hour and how many come. */
export function EventRow({
  event: e,
  tag = true,
}: {
  event: EventView;
  /** Says what kind of a plan it is. */
  tag?: boolean;
}) {
  const more = remark(e);
  return (
    <Link
      href={`/social/calendar/${e.id}`}
      data-event-id={e.id}
      className={PLAN_ROW}
    >
      <EventLeaf iso={e.startsAt} />
      <span className="min-w-0 flex-1">
        <b
          className={`line-clamp-2 leading-snug font-semibold break-words ${e.cancelled ? "line-through" : ""}`}
        >
          {e.title}
        </b>
        <span className="text-ink-muted block text-sm">
          <EventHour iso={e.startsAt} />, {crowd(e)}
          {more && (
            <span className={e.joined && !e.past ? "text-ok" : ""}>
              , {more}
            </span>
          )}
        </span>
      </span>
      {tag && (
        <StatusBadge tone={EVENT_TONE[e.category]}>
          {EVENT_CATEGORIES[e.category]}
        </StatusBadge>
      )}
    </Link>
  );
}

export type ProjectRowData = {
  id: string;
  title: string;
  progress: number;
  /** One quiet line: the state, what is missing, the part of the reader. */
  note: string;
  cover?: string | null;
};

/** A plan without a day: it goes on little by little, so its progress stands where the hour would. */
export function ProjectRow({
  project: p,
  tag = true,
  back,
}: {
  project: ProjectRowData;
  tag?: boolean;
  back?: string;
}) {
  return (
    <Link
      href={withBack(`/social/projects/${p.id}`, back)}
      className={PLAN_ROW}
    >
      <span className="bg-well text-brand-700 rounded-btn grid size-13 shrink-0 place-items-center overflow-hidden">
        {p.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/media/${p.cover}?size=thumb`}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <Icon name="hammer" size={24} />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <b className="line-clamp-2 leading-snug font-semibold break-words">
          {p.title}
        </b>
        <span className="text-ink-muted block text-sm">{p.note}</span>
        <ProgressBar
          value={p.progress}
          label={`Готовность ${p.title}`}
          className="mt-1"
        />
      </span>
      {tag && <StatusBadge>Проект</StatusBadge>}
    </Link>
  );
}
