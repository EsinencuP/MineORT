import { Disclosure } from "@/components/ui/disclosure";
import { ImagePicker } from "@/components/social/image-picker";
import { LocalDateTimeInput } from "@/components/social/local-datetime-input";
import {
  durationText,
  EVENT_AUDIENCE,
  EVENT_CATEGORIES,
  EVENT_DURATIONS,
} from "@/lib/social/event-rules";
import type { EventView } from "@/lib/social/events";

export const eventField = "field min-h-11 w-full font-normal";
export const eventLabel = "flex flex-col gap-1.5 font-medium";
const check = "flex min-h-11 items-center gap-3";
const hint = "text-ink-muted text-sm font-normal";

type Option = { id: string; name: string };
const withChosen = (
  list: Option[],
  id: string | null | undefined,
  name: string,
) => (id && !list.some((o) => o.id === id) ? [{ id, name }, ...list] : list);

/** Fields of an event, the same for a new one and for changes. */
export function EventFields({
  value,
  advanced,
  inGuild,
  markers,
  projects,
  chosen = {},
}: {
  value?: EventView;
  advanced: boolean;
  inGuild: boolean;
  markers: Option[];
  projects: Option[];
  /** Filled in beforehand: the form was opened from a day, a place or a project. */
  chosen?: {
    title?: string;
    day?: string;
    marker?: string;
    project?: string;
  };
}) {
  const duration = value?.durationMinutes ?? 120;
  const durations = EVENT_DURATIONS.includes(duration)
    ? EVENT_DURATIONS
    : [...EVENT_DURATIONS, duration].sort((a, b) => a - b);
  const places = withChosen(
    markers,
    value?.markerId,
    "Место, выбранное раньше",
  );
  const works = withChosen(
    projects,
    value?.projectId,
    "Проект, выбранный раньше",
  );
  return (
    <>
      <label className={eventLabel}>
        Название
        <input
          name="title"
          required
          minLength={3}
          maxLength={120}
          defaultValue={value?.title ?? chosen.title}
          className={eventField}
        />
      </label>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        {!value && (
          <LocalDateTimeInput
            label="Начало"
            initial={chosen.day && `${chosen.day}T19:00`}
          />
        )}
        <label className={eventLabel}>
          Сколько длится
          <select
            name="duration"
            defaultValue={duration}
            className={eventField}
          >
            {durations.map((m) => (
              <option key={m} value={m}>
                {durationText(m)}
              </option>
            ))}
          </select>
        </label>
        <label className={eventLabel}>
          Категория
          <select
            name="category"
            defaultValue={value?.category ?? "meetup"}
            className={eventField}
          >
            {Object.entries(EVENT_CATEGORIES).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className={eventLabel}>
          Сколько мест, по желанию
          <input
            name="seats"
            type="number"
            min={Math.max(1, value?.attendees ?? 1)}
            max={500}
            defaultValue={value?.seatsLimit ?? undefined}
            className={eventField}
          />
        </label>
      </div>
      <label className={eventLabel}>
        Что будет
        <textarea
          name="description"
          rows={4}
          maxLength={2000}
          defaultValue={value?.description}
          className={eventField}
        />
      </label>
      <label className={eventLabel}>
        Где
        <input
          name="place"
          maxLength={120}
          defaultValue={value?.place}
          className={eventField}
        />
      </label>
      <Disclosure label="Ещё: карта, правила, участники, обложка">
        <div className="flex flex-col gap-4">
          <div className="grid items-start gap-4 sm:grid-cols-2">
            {advanced && (
              <>
                <label className={eventLabel}>
                  Место на карте
                  <select
                    name="marker_id"
                    defaultValue={value?.markerId ?? chosen.marker ?? ""}
                    className={eventField}
                  >
                    <option value="">Не указывать</option>
                    {places.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <span className={hint}>Здесь ваши метки с карты.</span>
                </label>
                {works.length > 0 && (
                  <label className={eventLabel}>
                    Ваш проект
                    <select
                      name="project_id"
                      defaultValue={value?.projectId ?? chosen.project ?? ""}
                      className={eventField}
                    >
                      <option value="">Без проекта</option>
                      {works.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className={eventLabel}>
                  Кто увидит событие
                  <select
                    name="visibility"
                    defaultValue={value?.visibility ?? "signed_in"}
                    className={eventField}
                  >
                    {Object.entries(EVENT_AUDIENCE)
                      .filter(
                        ([id]) =>
                          id !== "guild" || inGuild || value?.visibility === id,
                      )
                      .map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                  </select>
                </label>
              </>
            )}
          </div>
          <fieldset className="flex flex-col">
            <legend className="mb-1 font-medium">Участники</legend>
            <label className={check}>
              <input
                type="checkbox"
                name="approval"
                defaultChecked={value?.approval}
                className="shrink-0"
              />
              Я сам подтверждаю каждую запись
            </label>
            <label className={check}>
              <input
                type="checkbox"
                name="public_list"
                defaultChecked={value?.publicList ?? true}
                className="shrink-0"
              />
              Показывать, кто придёт
            </label>
            <span className={hint}>
              Приглашённые вами игроки записываются без подтверждения. Список
              участников без второй отметки видите только вы.
            </span>
          </fieldset>
          <div className="flex flex-col gap-2">
            <p className="font-medium">Обложка, по желанию</p>
            {value?.coverMediaId && (
              <label className="flex min-h-11 items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/media/${value.coverMediaId}?size=thumb`}
                  alt="Обложка сейчас"
                  className="rounded-btn h-15 w-23 object-cover"
                />
                <input type="checkbox" name="drop_cover" />
                Убрать обложку
              </label>
            )}
            <ImagePicker max={1} />
          </div>
          <label className={eventLabel}>
            Правила, по желанию
            <textarea
              name="rules"
              rows={3}
              maxLength={1000}
              defaultValue={value?.rules}
              className={eventField}
            />
            <span className={hint}>Каждое правило с новой строки.</span>
          </label>
        </div>
      </Disclosure>
    </>
  );
}
