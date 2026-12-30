import Link from "next/link";
import type { ReactNode } from "react";
import {
  EventCalendar,
  type CalendarEvent,
} from "@/components/events/calendar";
import { ButtonLink } from "@/components/ui/button";
import { buttonClass } from "@/components/ui/button-styles";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Banner } from "@/components/ui/notice";
import { PageHead } from "@/components/ui/page";
import { RowList } from "@/components/ui/row";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { TabLinks } from "@/components/ui/tab-links";
import { projectNote, type ProjectCardData } from "@/lib/projects/store";
import { monthTitle, shiftMonth } from "@/lib/site/calendar";
import type { EventView } from "@/lib/social/events";
import { EventRow, ProjectRow } from "./plan-row";

export const SHOWS = {
  all: "Всё",
  events: "События",
  projects: "Проекты",
  mine: "Мои",
  done: "Прошедшие",
} as const;
export type Show = keyof typeof SHOWS;
export const isShow = (v: unknown): v is Show =>
  typeof v === "string" && Object.hasOwn(SHOWS, v);

/** The page with this list and this month; the month of today is left out. */
export function plansHref(show: Show, day?: string | null, page = 0) {
  const q = new URLSearchParams();
  if (show !== "all") q.set("show", show);
  if (day) q.set("d", day);
  if (page > 0) q.set("p", String(page));
  return `/social/calendar${q.size ? `?${q}` : ""}`;
}

export type PlansViewProps = {
  show: Show;
  /** The filters that have something to filter here. */
  shows: Show[];
  /** Null when this site has no events, or keeps them for those who have signed in. */
  calendar: {
    /** Any day of the month that is shown. */
    day: string;
    today: string;
    events: CalendarEvent[];
    /** The address of the calendar for a phone, for those who may have it. */
    toPhone: boolean;
  } | null;
  /** The calendar is there, but not for a guest. */
  closed: boolean;
  /** A guest sees only what was opened to everybody. */
  guest: boolean;
  /** Null when they could not be read. */
  events: EventView[] | null;
  projects: ProjectCardData[] | null;
  canCreate: boolean;
  createHref: string;
  /** What leads to the rest of a long list. */
  more?: ReactNode;
};

const LOGIN = "/login?return_to=%2Fsocial%2Fcalendar";

const EMPTY: Record<Show, [string, string]> = {
  all: ["Планов пока нет", "Соберите игроков на стройку, поход или конкурс."],
  events: ["Впереди событий нет", "Назначьте день, и игроки запишутся."],
  projects: [
    "Проектов пока нет",
    "Опишите, что строите и что для этого нужно.",
  ],
  mine: [
    "У вас пока нет планов",
    "Запишитесь на событие или помогите проекту.",
  ],
  done: ["Ещё ничего не прошло", "Здесь останутся итоги событий и проектов."],
};

function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section>
      {title && <h2 className="mb-2 text-lg">{title}</h2>}
      <RowList>{children}</RowList>
    </section>
  );
}

/** Everything the players are going to do: the month on the left, the list on the right. */
export function PlansView(p: PlansViewProps) {
  const { calendar, events, projects } = p;
  const month = calendar?.day.slice(0, 7);
  const elsewhere = calendar && month !== calendar.today.slice(0, 7);
  const anchor = elsewhere ? calendar.day : null;
  // both kinds together need a word over each; one kind is named by the filter already
  const both = !!events?.length && !!projects?.length;
  const nothing = events?.length === 0 && projects?.length === 0;
  const arrow = buttonClass("ghost", "size-11 px-0!");
  const [title, description] = EMPTY[p.show];
  return (
    <>
      <PageHead
        title="Планы"
        action={
          p.canCreate && (
            <ButtonLink href={p.createHref}>
              <Icon name="plus" />
              Создать
            </ButtonLink>
          )
        }
      />
      <div
        className={`grid items-start gap-5 lg:gap-6 ${calendar || p.closed ? "lg:grid-cols-2" : ""}`}
      >
        {p.closed && (
          <EmptyState
            title="Календарь видят вошедшие игроки"
            action={<ButtonLink href={LOGIN}>Войти через Telegram</ButtonLink>}
          />
        )}
        {calendar && (
          <Card
            aria-label="Календарь"
            className="min-w-0 p-3 sm:p-4 lg:sticky lg:top-6"
          >
            <div className="mb-2 flex items-center">
              <h2 className="min-w-0 flex-1 px-1.5">
                {monthTitle(calendar.day)}
              </h2>
              <Link
                href={plansHref(p.show, shiftMonth(calendar.day, -1))}
                scroll={false}
                aria-label="Предыдущий месяц"
                className={arrow}
              >
                <Icon name="chevron-left" />
              </Link>
              {elsewhere && (
                <Link
                  href={plansHref(p.show)}
                  scroll={false}
                  className={buttonClass("ghost", "px-2!")}
                >
                  Сегодня
                </Link>
              )}
              <Link
                href={plansHref(p.show, shiftMonth(calendar.day, 1))}
                scroll={false}
                aria-label="Следующий месяц"
                className={arrow}
              >
                <Icon name="chevron-right" />
              </Link>
            </div>
            <EventCalendar
              key={calendar.day}
              day={calendar.day}
              events={calendar.events}
              canCreate={p.canCreate}
            />
            {calendar.toPhone && (
              <Link
                href="/dashboard/calendar"
                className="text-brand-700 mt-2 inline-flex min-h-11 items-center gap-2 px-1.5 font-semibold"
              >
                <Icon name="link" />
                Календарь в телефоне
              </Link>
            )}
          </Card>
        )}
        <div className="grid min-w-0 gap-5">
          {p.shows.length > 1 && (
            <TabLinks
              label="Какие планы"
              items={p.shows.map((show) => ({
                label: SHOWS[show],
                href: plansHref(show, anchor),
                current: show === p.show,
              }))}
            />
          )}
          {p.guest && !p.closed && (
            <Banner
              tone="info"
              action={
                <ButtonLink href={LOGIN}>Войти через Telegram</ButtonLink>
              }
            >
              Большую часть событий видят только игроки.
            </Banner>
          )}
          {(events === null || projects === null) && (
            <ErrorState
              title="Не удалось загрузить планы"
              description="Обновите страницу через минуту."
            />
          )}
          {nothing && (
            <EmptyState
              title={title}
              description={
                p.canCreate
                  ? description
                  : "Как только появятся, они будут здесь."
              }
            />
          )}
          {!!events?.length && (
            <Section title={both ? "По дням" : undefined}>
              {events.map((e) => (
                <li key={e.id}>
                  <EventRow event={e} />
                </li>
              ))}
            </Section>
          )}
          {!!projects?.length && (
            <Section title={both ? "Без даты, делаем понемногу" : undefined}>
              {projects.map((project) => (
                <li key={project.id}>
                  <ProjectRow
                    project={{
                      ...project,
                      note: projectNote(project),
                      cover: project.coverMediaId,
                    }}
                    back={plansHref(p.show, anchor)}
                  />
                </li>
              ))}
            </Section>
          )}
          {p.more}
        </div>
      </div>
    </>
  );
}
