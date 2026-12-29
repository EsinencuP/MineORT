import Link from "next/link";
import type { ReactNode } from "react";
import {
  answerEventRequestAction,
  joinEventAction,
  leaveEventAction,
  waitlistEventAction,
} from "@/app/actions/social";
import { PlaceCard } from "@/components/map/mini-map";
import { Countdown } from "@/components/portal/countdown";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { LocalTime } from "@/components/social/local-time";
import { PendingButton } from "@/components/social/pending-button";
import { buttonClass, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  EVENT_AUDIENCE,
  EVENT_CATEGORIES,
  eventState,
  type EventCategory,
} from "@/lib/social/event-rules";
import type { Place } from "@/lib/social/builds";
import type { EventResults, EventView as Event } from "@/lib/social/events";
import { plural } from "@/lib/site/plural";
import { EventRange } from "./event-time";
import { crowd } from "./event-tile";

const ART: Record<EventCategory, string> = {
  build: "/art/house.webp",
  meetup: "/art/hero.webp",
  contest: "/art/landscape.webp",
  other: "/art/cherry.webp",
};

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
        <h2 className="text-lg">Событие отменено</h2>
        {e.cancelReason && (
          <p className="break-words">Причина: {e.cancelReason}</p>
        )}
      </>
    );
  if (e.past)
    return e.joined ? (
      <>
        <h2 className="text-lg">Участие засчитано</h2>
        <p>Событие появилось в вашем профиле.</p>
        <ButtonLink href="/dashboard/privacy" variant="secondary">
          Кто это видит
        </ButtonLink>
      </>
    ) : (
      <>
        <h2 className="text-lg">Событие прошло</h2>
        <p>
          Было {plural(e.attendees, "участник", "участника", "участников")}.
        </p>
      </>
    );

  const seats = (
    <>
      <h2 className="text-lg">
        {e.seatsLimit !== null
          ? `${crowd(e)} занято`
          : e.attendees
            ? crowd(e)
            : "Пока никто не записался"}
      </h2>
      {e.seatsLimit !== null && (
        <div
          role="progressbar"
          aria-label="Занято мест"
          aria-valuenow={e.attendees}
          aria-valuemin={0}
          aria-valuemax={e.seatsLimit}
          className="bg-well h-2.5"
        >
          <div
            className="bg-brand-500 h-full"
            style={{
              width: `${Math.min(100, Math.round((e.attendees / e.seatsLimit) * 100))}%`,
            }}
          />
        </div>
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
        <p>
          <b className="font-semibold">Вы записаны.</b>{" "}
          {e.started ? (
            "Событие уже идёт."
          ) : (
            <>
              Напомним перед началом, как выбрано в{" "}
              <Link
                href="/dashboard/notifications/settings"
                className="underline underline-offset-4"
              >
                уведомлениях
              </Link>
              .
            </>
          )}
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
            Получить допуск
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
      <p className="text-ink-muted text-sm">
        {e.approval
          ? "Организатор подтверждает каждую запись."
          : "Отменить запись можно до начала."}
      </p>
    </>
  );
}

/** Page of an event (approved screen A). */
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
  comments,
}: EventViewProps) {
  const state = eventState(e);
  const rules = e.rules.split("\n").filter((line) => line.trim());
  const draft = e.visibility === "private";
  return (
    <div className="flex flex-col gap-6">
      <article className="border-line art-bg grid overflow-hidden rounded-(--radius-card) border md:grid-cols-2">
        <div className="flex flex-col items-start gap-3 p-5 sm:p-7">
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone={state.tone}>{state.text}</StatusBadge>
            <StatusBadge>{EVENT_CATEGORIES[e.category]}</StatusBadge>
            {draft && !e.cancelled && (
              <StatusBadge tone="warn">Черновик</StatusBadge>
            )}
            {e.visibility === "guild" && <StatusBadge>Для гильдии</StatusBadge>}
          </div>
          <h1 className="text-[clamp(1.5rem,4vw,2.1rem)] leading-tight break-words">
            {e.title}
          </h1>
          <p>
            <EventRange from={e.startsAt} to={e.endsAt} />
          </p>
          {e.rescheduledFrom && !e.cancelled && !e.past && (
            <p className="text-warn text-sm">
              Перенесено, раньше: <LocalTime iso={e.rescheduledFrom} />
            </p>
          )}
          {!e.cancelled && !e.past && (
            <p className="text-2xl">
              <Countdown target={e.startsAt} />
            </p>
          )}
          <div className="mt-auto flex flex-wrap gap-2 pt-2">
            {advanced && !e.past && !e.cancelled && !draft && (
              <a
                href={`/api/calendar/event/${e.id}`}
                className={buttonClass("secondary", "bg-surface!")}
              >
                Добавить в календарь
              </a>
            )}
            {e.canManage && !e.cancelled && (!e.past || viewer.organizer) && (
              <ButtonLink
                href={`/social/calendar/${e.id}/edit`}
                variant={e.past && !e.hasResults ? "primary" : "secondary"}
                className={e.past && !e.hasResults ? "" : "bg-surface!"}
              >
                {!e.past
                  ? "Настроить событие"
                  : e.hasResults
                    ? "Изменить итоги"
                    : "Подвести итоги"}
              </ButtonLink>
            )}
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={
            e.coverMediaId ? `/api/media/${e.coverMediaId}` : ART[e.category]
          }
          alt=""
          className={`h-44 w-full md:h-full md:max-h-96 ${e.coverMediaId ? "object-cover" : "object-contain"}`}
        />
      </article>

      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-6 max-lg:order-2">
          {draft && !e.cancelled && (
            <p className="bg-warn-bg text-warn rounded-btn px-4 py-3">
              Черновик видят только вы и приглашённые игроки. Чтобы показать
              событие остальным, выберите в настройках «{EVENT_AUDIENCE.public}»
              или «{EVENT_AUDIENCE.signed_in}».
            </p>
          )}
          {requests.length > 0 && !e.started && !e.cancelled && (
            <section aria-labelledby="requests">
              <h2 id="requests" className="mb-3 text-xl">
                Заявки: {requests.length}
              </h2>
              <ul className="grid gap-2.5">
                {requests.map((p) => (
                  <li
                    key={p.id}
                    className="border-line bg-surface rounded-btn flex flex-wrap items-center gap-3 border px-4 py-2"
                  >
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
            </section>
          )}
          {results && e.hasResults && (
            <section aria-labelledby="results">
              <h2 id="results" className="mb-3 text-xl">
                Итоги
              </h2>
              {results.winners.length > 0 && (
                <ol className="mb-4 grid gap-2.5">
                  {results.winners.map((w) => (
                    <li key={w.userId} className="flex items-center gap-3.5">
                      <b className="font-pixel w-7 shrink-0 text-[26px] leading-none">
                        {w.place}
                      </b>
                      <Player {...w} />
                    </li>
                  ))}
                </ol>
              )}
              {e.results && (
                <p className="max-w-[62ch] break-words whitespace-pre-line">
                  {e.results}
                </p>
              )}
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
          {e.description && (
            <section aria-labelledby="about">
              <h2 id="about" className="mb-2 text-xl">
                {e.past ? "Что было" : "Что будет"}
              </h2>
              <p className="max-w-[62ch] break-words whitespace-pre-line">
                {e.description}
              </p>
            </section>
          )}
          {rules.length > 0 && (
            <section aria-labelledby="rules">
              <h2 id="rules" className="mb-2 text-xl">
                Правила
              </h2>
              <ul className="grid list-[square] gap-1.5 pl-5">
                {rules.map((line, n) => (
                  <li key={n} className="max-w-[62ch] break-words">
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {people.length > 0 && (
            <section aria-labelledby="people">
              <h2 id="people" className="mb-3 text-xl">
                {e.past ? "Кто был" : "Кто придёт"}
              </h2>
              <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {people.slice(0, 60).map((p) => (
                  <li key={p.id} className="flex min-h-11 items-center gap-2.5">
                    <Player {...p} />
                  </li>
                ))}
              </ul>
              {people.length > 60 && (
                <p className="text-ink-muted mt-2 text-sm">
                  И ещё {people.length - 60}
                </p>
              )}
              {!e.publicList && (
                <p className="text-ink-muted mt-2 text-sm">
                  Этот список видите только вы.
                </p>
              )}
            </section>
          )}
          {extra}
          {comments}
        </div>

        {/* on a phone the sign-up comes before the text, the rest of the column after it */}
        <aside className="flex min-w-0 flex-col gap-4 max-lg:contents">
          <Card
            className="flex flex-col gap-3 max-lg:order-1 sm:p-5"
            id="sign-up"
          >
            <SignUp event={e} viewer={viewer} advanced={advanced} back={back} />
          </Card>
          {(place || e.place) && (
            <Card className="flex flex-col gap-3 max-lg:order-3 sm:p-5">
              <h2 className="text-lg">Где</h2>
              {e.place && <p className="break-words">{e.place}</p>}
              {place && <PlaceCard place={place} back={back} />}
            </Card>
          )}
          {project && (
            <Card className="flex flex-col gap-2 max-lg:order-3 sm:p-5">
              <h2 className="text-lg">Проект</h2>
              <Link
                href={`/social/projects/${project.id}`}
                className="break-words underline underline-offset-4"
              >
                {project.title}
              </Link>
            </Card>
          )}
          <Card className="flex flex-col gap-3 max-lg:order-3 sm:p-5">
            <h2 className="text-lg">Организатор</h2>
            <div className="flex items-center gap-2.5">
              <Player name={e.organizerName} nick={e.organizerNick} />
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
