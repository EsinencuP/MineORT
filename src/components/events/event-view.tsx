import Link from "next/link";
import type { ReactNode } from "react";
import {
  answerEventRequestAction,
  joinEventAction,
  leaveEventAction,
  waitlistEventAction,
} from "@/app/actions/social";
import { mapHref, PlaceCard } from "@/components/map/mini-map";
import { Countdown } from "@/components/portal/countdown";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { LocalTime } from "@/components/social/local-time";
import { PendingButton } from "@/components/social/pending-button";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { LongText } from "@/components/ui/long-text";
import { ProgressBar } from "@/components/ui/progress-bar";
import { RowLink, RowList } from "@/components/ui/row";
import { StatusBadge } from "@/components/ui/status-badge";
import { Tabs } from "@/components/ui/tabs";
import { EVENT_CATEGORIES } from "@/lib/social/event-rules";
import type { Place } from "@/lib/social/builds";
import type { EventResults, EventView as Event } from "@/lib/social/events";
import { plural } from "@/lib/site/plural";
import { EventRange } from "./event-time";
import { crowd } from "@/components/plans/plan-row";

type Person = { id: string; name: string; nick: string | null };

export type EventViewProps = {
  event: Event;
  viewer: { signedIn: boolean; canPublish: boolean; organizer: boolean };
  /** The waiting list, the export and a place on the map are a module that can be off. */
  advanced: boolean;
  place: Place | null;
  project: { id: string; title: string } | null;
  results: EventResults | null;
  /** Who comes; empty when this viewer may not see the list. */
  people?: Person[];
  /** Who waits for the organiser's answer. */
  requests?: Person[];
  back: string;
  /** What players bring to a shared build. */
  extra?: ReactNode;
  /** Posts of the feed about the event. */
  posts?: ReactNode;
  comments?: ReactNode;
};

function Player({
  name,
  nick,
  note,
}: {
  name: string;
  nick: string | null;
  note?: string;
}) {
  return (
    <>
      <MinecraftAvatar nick={nick} size={32} />
      <span className="min-w-0 break-words">
        {nick ? (
          <Link
            href={`/players/${nick}`}
            className="font-semibold underline-offset-4 hover:underline"
          >
            {nick}
          </Link>
        ) : (
          <b className="font-semibold">{name}</b>
        )}
        {note && <span className="text-ink-muted block text-sm">{note}</span>}
      </span>
    </>
  );
}

/** What the reader can do about the event now. */
function SignUp({
  event: e,
  viewer,
  advanced,
  back,
}: Pick<EventViewProps, "event" | "viewer" | "advanced" | "back">) {
  const hidden = (
    <>
      <input type="hidden" name="event_id" value={e.id} />
      <input type="hidden" name="return_to" value={back} />
    </>
  );
  const taken = e.attendees + e.reserved;
  const full = e.seatsLimit !== null && taken >= e.seatsLimit;
  const waitlist = (action: string, text: string, quiet = false) => (
    <form action={waitlistEventAction}>
      {hidden}
      <PendingButton
        name="event_action"
        value={action}
        variant={quiet ? "ghost" : "primary"}
        className="w-full"
        pendingText="…"
      >
        {text}
      </PendingButton>
    </form>
  );

  if (e.cancelled)
    return (
      <>
        <h2>Событие отменено</h2>
        {e.cancelReason && (
          <p className="break-words">Причина: {e.cancelReason}</p>
        )}
      </>
    );
  if (e.past)
    return e.joined ? (
      <>
        <h2>Участие засчитано</h2>
        <p>Событие появилось в вашем профиле.</p>
      </>
    ) : (
      <>
        <h2>Событие прошло</h2>
        <p>
          Было {plural(e.attendees, "участник", "участника", "участников")}.
        </p>
      </>
    );

  const seats = (
    <>
      <h2>
        {e.seatsLimit !== null
          ? `${crowd(e)} занято`
          : e.attendees
            ? crowd(e)
            : "Пока никто не записался"}
      </h2>
      {e.seatsLimit !== null && (
        <ProgressBar
          value={Math.min(100, Math.round((e.attendees / e.seatsLimit) * 100))}
          label="Занято мест"
        />
      )}
      {e.reserved > 0 && (
        <p className="text-ink-muted text-sm">
          Ещё {plural(e.reserved, "место ждёт", "места ждут", "мест ждут")}{" "}
          ответа из очереди.
        </p>
      )}
    </>
  );
  if (e.joined)
    return (
      <>
        {seats}
        <p className="text-ok flex items-center gap-2 font-semibold">
          <Icon name="check" />
          {e.started ? "Вы записаны, событие идёт" : "Вы записаны"}
        </p>
        {!e.started && (
          <form action={leaveEventAction}>
            {hidden}
            <PendingButton
              variant="ghost"
              className="w-full"
              pendingText="Отменяем…"
            >
              Отменить запись
            </PendingButton>
          </form>
        )}
      </>
    );
  if (e.started)
    return (
      <>
        {seats}
        <p className="text-ink-muted">Запись закрылась с началом события.</p>
      </>
    );
  if (!viewer.signedIn)
    return (
      <>
        {seats}
        <ButtonLink href={`/login?return_to=${encodeURIComponent(back)}`}>
          Войти и записаться
        </ButtonLink>
      </>
    );
  if (!viewer.canPublish)
    return (
      <>
        {seats}
        <p className="text-ink-muted">
          Записаться могут участники сервера.{" "}
          <Link
            href="/onboarding/minecraft"
            className="underline underline-offset-4"
          >
            Получить доступ
          </Link>
        </p>
      </>
    );
  if (e.requested)
    return (
      <>
        {seats}
        <p>
          <b className="font-semibold">Заявка отправлена.</b> Организатор
          подтверждает каждую запись, ответ придёт в уведомлениях.
        </p>
        <form action={leaveEventAction}>
          {hidden}
          <PendingButton
            variant="ghost"
            className="w-full"
            pendingText="Отзываем…"
          >
            Отозвать заявку
          </PendingButton>
        </form>
      </>
    );
  if (advanced && e.offeredUntil)
    return (
      <>
        {seats}
        <p>
          Для вас освободилось место. Подтвердите до{" "}
          <LocalTime iso={e.offeredUntil} />.
        </p>
        {waitlist("confirm", "Подтвердить место")}
        {waitlist("leave_waitlist", "Отказаться", true)}
      </>
    );
  if (advanced && e.waiting)
    return (
      <>
        {seats}
        <p>Вы в листе ожидания. Напишем, когда освободится место.</p>
        {waitlist("leave_waitlist", "Выйти из очереди", true)}
      </>
    );
  if (full && !e.approval)
    return (
      <>
        {seats}
        {advanced ? (
          <>
            <p>Мест нет, но можно встать в очередь: кто-то может отказаться.</p>
            {waitlist("waitlist", "Встать в очередь")}
          </>
        ) : (
          <p className="text-ink-muted">Мест нет.</p>
        )}
      </>
    );
  return (
    <>
      {seats}
      <form action={joinEventAction}>
        {hidden}
        <PendingButton className="w-full" pendingText="Записываем…">
          {e.approval ? "Подать заявку" : "Записаться"}
        </PendingButton>
      </form>
      {e.approval && (
        <p className="text-ink-muted text-sm">
          Организатор подтверждает каждую запись.
        </p>
      )}
    </>
  );
}

function People({ people, note }: { people: Person[]; note?: string }) {
  return (
    <>
      {note && <p className="text-ink-muted mb-3">{note}</p>}
      <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
        {people.slice(0, 60).map((p) => (
          <li key={p.id} className="flex min-h-11 items-center gap-3">
            <Player {...p} />
          </li>
        ))}
      </ul>
      {people.length > 60 && (
        <p className="text-ink-muted mt-2">И ещё {people.length - 60}</p>
      )}
    </>
  );
}

/** Page of an event: when, where and the sign-up first, everything else in tabs. */
export function EventView({
  event: e,
  viewer,
  advanced,
  place,
  project,
  results,
  people = [],
  requests = [],
  back,
  extra,
  posts,
  comments,
}: EventViewProps) {
  const rules = e.rules.split("\n").filter((line) => line.trim());
  const draft = e.visibility === "private";
  const manage = e.canManage && !e.cancelled && (!e.past || viewer.organizer);
  const line = "flex items-start gap-2.5";
  const sign = "text-ink-muted mt-0.5";

  const about = (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        {results && e.hasResults && (
          <section aria-labelledby="results">
            <h2 id="results" className="mb-3">
              Итоги
            </h2>
            {results.winners.length > 0 && (
              <ol className="mb-4 grid gap-2.5">
                {results.winners.map((w) => (
                  <li key={w.userId} className="flex items-center gap-3.5">
                    <b className="w-7 shrink-0 text-[26px] leading-none">
                      {w.place}
                    </b>
                    <Player {...w} />
                  </li>
                ))}
              </ol>
            )}
            {e.results && <LongText text={e.results} />}
            {results.images.length > 0 && (
              <ul className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {results.images.map((id, n) => (
                  <li key={id}>
                    <a
                      href={`/api/media/${id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/media/${id}?size=thumb`}
                        alt={`Снимок события ${n + 1}`}
                        loading="lazy"
                        className="bg-well rounded-btn aspect-[4/3] w-full object-cover"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {e.description ? (
          <p className="max-w-[68ch] break-words whitespace-pre-line">
            {e.description}
          </p>
        ) : (
          !e.hasResults &&
          rules.length === 0 && (
            <p className="text-ink-muted">Организатор не добавил описание.</p>
          )
        )}
        {rules.length > 0 && (
          <section aria-labelledby="rules">
            <h2 id="rules" className="mb-2">
              Правила
            </h2>
            <ul className="grid list-[square] gap-1.5 pl-5">
              {rules.map((text, n) => (
                <li key={n} className="max-w-[68ch] break-words">
                  {text}
                </li>
              ))}
            </ul>
          </section>
        )}
        {posts}
      </div>
      {(place || project) && (
        <aside className="flex min-w-0 flex-col gap-4">
          {place && (
            <Card aria-label="Место" className="flex flex-col gap-3">
              <PlaceCard place={place} back={back} />
            </Card>
          )}
          {project && (
            <RowList>
              <li>
                <RowLink
                  href={`/social/projects/${project.id}`}
                  icon="hammer"
                  title={project.title}
                  note="Проект, для которого собираемся"
                />
              </li>
            </RowList>
          )}
        </aside>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h1>{e.title}</h1>
          <p className="text-ink-muted mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            {EVENT_CATEGORIES[e.category]}
            {draft && !e.cancelled && (
              <StatusBadge tone="warn">Черновик</StatusBadge>
            )}
            {e.visibility === "guild" && <StatusBadge>Для гильдии</StatusBadge>}
          </p>
        </div>
        {manage && (
          <ButtonLink
            href={`/social/calendar/${e.id}/edit`}
            variant={e.past && !e.hasResults ? "primary" : "secondary"}
          >
            {!e.past
              ? "Настроить"
              : e.hasResults
                ? "Изменить итоги"
                : "Подвести итоги"}
          </ButtonLink>
        )}
      </header>

      <Card className="grid gap-x-8 gap-y-5 md:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 gap-6">
          <ul className="flex min-w-0 flex-1 flex-col gap-3">
            <li className={line}>
              <Icon name="calendar" size={24} className={sign} />
              <div className="min-w-0">
                <p className="text-lg leading-7 font-semibold">
                  <EventRange from={e.startsAt} to={e.endsAt} />
                </p>
                {e.rescheduledFrom && !e.cancelled && !e.past && (
                  <p className="text-warn">
                    Перенесено, раньше: <LocalTime iso={e.rescheduledFrom} />
                  </p>
                )}
                {advanced && !e.past && !e.cancelled && !draft && (
                  <a
                    href={`/api/calendar/event/${e.id}`}
                    className="text-brand-700 inline-flex min-h-11 items-center font-semibold"
                  >
                    Добавить в календарь
                  </a>
                )}
              </div>
            </li>
            {!e.cancelled && !e.started && (
              <li className={line}>
                <Icon name="hourglass" size={24} className={sign} />
                <p className="flex flex-wrap items-baseline gap-x-2">
                  До начала <Countdown target={e.startsAt} />
                </p>
              </li>
            )}
            {(e.place || place) && (
              <li className={line}>
                <Icon name="pin" size={24} className={sign} />
                <p className="min-w-0 break-words">
                  {e.place || place?.name}
                  {place && (
                    <>
                      {". "}
                      <a
                        href={mapHref(place.id, back)}
                        className="text-brand-700 font-semibold underline underline-offset-4"
                      >
                        На карте
                      </a>
                    </>
                  )}
                </p>
              </li>
            )}
            <li className={line}>
              <Icon name="user" size={24} className={sign} />
              <p className="min-w-0 break-words">
                Организатор{" "}
                {e.organizerNick ? (
                  <Link
                    href={`/players/${e.organizerNick}`}
                    className="font-semibold underline-offset-4 hover:underline"
                  >
                    {e.organizerNick}
                  </Link>
                ) : (
                  <b className="font-semibold">{e.organizerName}</b>
                )}
              </p>
            </li>
          </ul>
          {e.coverMediaId && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/media/${e.coverMediaId}`}
              alt=""
              className="rounded-btn hidden h-44 w-60 shrink-0 object-cover lg:block"
            />
          )}
        </div>
        <section
          id="sign-up"
          aria-label="Запись"
          className="border-line flex flex-col gap-3 max-md:border-t max-md:pt-4 md:border-l md:pl-8"
        >
          <SignUp event={e} viewer={viewer} advanced={advanced} back={back} />
        </section>
      </Card>

      {draft && !e.cancelled && (
        <p className="bg-warn-bg text-warn rounded-btn px-4 py-3">
          Черновик видят только вы и приглашённые игроки. Показать событие
          остальным можно в его настройках.
        </p>
      )}
      {requests.length > 0 && !e.started && !e.cancelled && (
        <Card aria-labelledby="requests" className="border-brand-600 py-3">
          <h2 id="requests" className="text-lg">
            Ждут вашего ответа: {requests.length}
          </h2>
          <ul className="divide-line divide-y">
            {requests.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-2">
                <Player {...p} />
                <form
                  action={answerEventRequestAction}
                  className="ml-auto flex gap-2"
                >
                  <input type="hidden" name="event_id" value={e.id} />
                  <input type="hidden" name="player" value={p.id} />
                  <input type="hidden" name="return_to" value={back} />
                  <PendingButton name="answer" value="yes" pendingText="…">
                    Принять
                  </PendingButton>
                  <PendingButton
                    name="answer"
                    value="no"
                    variant="ghost"
                    pendingText="…"
                  >
                    Отклонить
                  </PendingButton>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Tabs
        label="Разделы события"
        tabs={[
          { id: "about", label: "О событии", content: about },
          ...(people.length > 0
            ? [
                {
                  id: "people",
                  label: e.past ? "Кто был" : "Кто придёт",
                  count: people.length,
                  content: (
                    <People
                      people={people}
                      note={
                        e.publicList
                          ? undefined
                          : "Этот список видите только вы."
                      }
                    />
                  ),
                },
              ]
            : []),
          ...(extra ? [{ id: "raid", label: "Вклад", content: extra }] : []),
          ...(comments
            ? [{ id: "talk", label: "Обсуждение", content: comments }]
            : []),
        ]}
      />
    </div>
  );
}
