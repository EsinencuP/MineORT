import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  cancelEventAction,
  inviteEventPlayerAction,
  removeEventImageAction,
  rescheduleEventAction,
  saveEventAction,
  saveEventResultsAction,
} from "@/app/actions/social";
import {
  EventFields,
  eventField,
  eventLabel,
} from "@/components/events/event-fields";
import { EventRange } from "@/components/events/event-time";
import { ImagePicker } from "@/components/social/image-picker";
import { LocalDateTimeInput } from "@/components/social/local-datetime-input";
import { PendingButton } from "@/components/social/pending-button";
import { Card } from "@/components/ui/card";
import { KeepForm } from "@/components/ui/keep-form";
import { Page, PageHead } from "@/components/ui/page";
import { Tabs } from "@/components/ui/tabs";
import { requireUser } from "@/lib/auth/guards";
import { requireFlag } from "@/lib/flags";
import { MAX_EVENT_IMAGES, MAX_WINNERS } from "@/lib/social/event-rules";
import { eventFormOptions } from "@/lib/social/event-options";
import {
  attendeesOf,
  calendarEnabled,
  EVENT_ID,
  eventPath,
  getEvent,
  getEventResults,
  type EventView,
} from "@/lib/social/events";
import { getViewer, type Viewer } from "@/lib/social/viewer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Настроить событие" };

const OK_TEXTS = {
  saved: "Событие сохранено.",
  invited: "Приглашение отправлено.",
  rescheduled: "Событие перенесено. Участники получат уведомление.",
  image_removed: "Снимок удалён.",
};

/** Places, a few words and pictures: what the event ended with. */
async function Results({
  event: e,
  viewer,
}: {
  event: EventView;
  viewer: Viewer;
}) {
  const [people, results] = await Promise.all([
    attendeesOf(viewer, e),
    getEventResults(e),
  ]);
  const rows = Math.min(MAX_WINNERS, Math.max(3, results.winners.length + 1));
  const room = MAX_EVENT_IMAGES - results.images.length;
  const id = <input type="hidden" name="event_id" value={e.id} />;
  return (
    <>
      <Card>
        <h2 className="mb-1">Итоги</h2>
        <p className="text-ink-muted mb-4">
          Призёров, рассказ и снимки увидят все, кому видно событие. Любое поле
          можно оставить пустым.
        </p>
        <form action={saveEventResultsAction} className="flex flex-col gap-4">
          {id}
          {Array.from({ length: rows }, (_, n) => {
            const w = results.winners[n];
            return (
              <fieldset
                key={n}
                className="grid gap-3 sm:grid-cols-[6rem_1fr_1fr]"
              >
                <legend className="sr-only">Призёр {n + 1}</legend>
                <label className={eventLabel}>
                  Место
                  <input
                    name="winner_place"
                    type="number"
                    min={1}
                    max={MAX_WINNERS}
                    defaultValue={w?.place ?? n + 1}
                    className={eventField}
                  />
                </label>
                <label className={eventLabel}>
                  Игрок
                  <select
                    name="winner"
                    defaultValue={w?.userId ?? ""}
                    className={eventField}
                  >
                    <option value="">Не указан</option>
                    {people.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nick ?? p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={eventLabel}>
                  За что
                  <input
                    name="winner_note"
                    maxLength={120}
                    defaultValue={w?.note}
                    className={eventField}
                  />
                </label>
              </fieldset>
            );
          })}
          <label className={eventLabel}>
            Рассказ
            <textarea
              name="results"
              rows={4}
              maxLength={2000}
              defaultValue={e.results}
              className={eventField}
            />
          </label>
          {room > 0 && (
            <div className="flex flex-col gap-1.5">
              <p className="font-medium">Снимки</p>
              <ImagePicker max={room} />
            </div>
          )}
          <PendingButton className="self-start" pendingText="Публикуем…">
            {e.hasResults ? "Сохранить итоги" : "Опубликовать итоги"}
          </PendingButton>
        </form>
      </Card>
      {results.images.length > 0 && (
        <Card>
          <h2 className="mb-3">Снимки события</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {results.images.map((media, n) => (
              <li key={media}>
                <form action={removeEventImageAction} className="grid gap-1">
                  {id}
                  <input type="hidden" name="media_id" value={media} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/media/${media}?size=thumb`}
                    alt={`Снимок ${n + 1}`}
                    className="rounded-btn aspect-[4/3] w-full object-cover"
                  />
                  <PendingButton variant="ghost" pendingText="…">
                    Удалить
                  </PendingButton>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

export default async function EditEventPage({
  params,
  searchParams,
}: PageProps<"/social/calendar/[id]/edit">) {
  await requireFlag("ff_p1b_social");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!EVENT_ID.test(id)) notFound();
  const here = `${eventPath(id)}/edit`;
  await requireUser(here);
  const viewer = await getViewer();
  const e = await getEvent(viewer, id);
  const organizer = e?.organizerId === viewer.userId;
  if (!e?.canManage || e.cancelled || (e.past && !organizer)) notFound();
  const event = <input type="hidden" name="event_id" value={id} />;
  const back = <input type="hidden" name="return_to" value={here} />;
  return (
    <Page
      narrow
      up={{ label: e.title, href: eventPath(id) }}
      feedback={sp}
      okTexts={OK_TEXTS}
    >
      <PageHead title={e.past ? "Итоги события" : "Настроить событие"} />
      {e.past ? (
        <div className="flex flex-col gap-5">
          <Results event={e} viewer={viewer} />
        </div>
      ) : (
        <Tabs
          label="Что изменить"
          tabs={[
            ...(organizer
              ? [
                  {
                    id: "main",
                    label: "Событие",
                    content: (
                      <Card aria-label="Событие">
                        <KeepForm
                          action={saveEventAction}
                          className="flex flex-col gap-4"
                        >
                          {event}
                          <EventFields
                            value={e}
                            advanced={calendarEnabled()}
                            {...await eventFormOptions(viewer.userId!)}
                          />
                          <PendingButton
                            className="self-start"
                            pendingText="Сохраняем…"
                          >
                            Сохранить
                          </PendingButton>
                        </KeepForm>
                      </Card>
                    ),
                  },
                ]
              : []),
            {
              id: "move",
              label: "Время",
              content: (
                <Card aria-label="Время">
                  <p className="text-ink-muted mb-4">
                    Сейчас: <EventRange from={e.startsAt} to={e.endsAt} />
                  </p>
                  <form
                    action={rescheduleEventAction}
                    className="flex flex-col items-start gap-4"
                  >
                    {event}
                    {back}
                    <LocalDateTimeInput label="Новое время" withZone={false} />
                    <PendingButton variant="secondary" pendingText="Переносим…">
                      Перенести
                    </PendingButton>
                  </form>
                </Card>
              ),
            },
            ...(organizer && calendarEnabled() && !e.started
              ? [
                  {
                    id: "invite",
                    label: "Пригласить",
                    content: (
                      <Card aria-label="Пригласить игрока">
                        <form
                          action={inviteEventPlayerAction}
                          className="flex flex-wrap items-end gap-3"
                        >
                          {event}
                          {back}
                          <label className={`${eventLabel} min-w-48 flex-1`}>
                            Ник игрока
                            <input
                              name="nick"
                              required
                              pattern="[A-Za-z0-9_]{3,16}"
                              className={eventField}
                            />
                          </label>
                          <PendingButton variant="secondary" pendingText="…">
                            Пригласить
                          </PendingButton>
                        </form>
                      </Card>
                    ),
                  },
                ]
              : []),
            {
              id: "cancel",
              label: "Отменить",
              content: (
                <Card aria-label="Отменить событие">
                  <form
                    action={cancelEventAction}
                    className="flex flex-wrap items-end gap-3"
                  >
                    {event}
                    <input
                      type="hidden"
                      name="return_to"
                      value={eventPath(id)}
                    />
                    <label className={`${eventLabel} min-w-48 flex-1`}>
                      Причина
                      <input
                        name="reason"
                        maxLength={300}
                        className={eventField}
                      />
                    </label>
                    <PendingButton variant="danger" pendingText="Отменяем…">
                      Отменить событие
                    </PendingButton>
                  </form>
                </Card>
              ),
            },
          ]}
        />
      )}
    </Page>
  );
}
