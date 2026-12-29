import { ImagePicker } from "@/components/social/image-picker";
import { BUILD_CATEGORIES, MAX_BUILD_IMAGES } from "@/lib/social/build-rules";
import type { Build } from "@/lib/social/builds";

const field = "field min-h-11 w-full font-normal";
const label = "flex flex-col gap-1.5 font-medium";

/** Fields of a build, the same for a new one and for changes. */
export function BuildFields({
  value,
  markers,
  projects,
  marker,
}: {
  value?: Build;
  markers: { id: string; name: string }[];
  projects: { id: string; title: string }[];
  /** Chosen in advance: the form was opened from a marker on the map. */
  marker?: string;
}) {
  const room = MAX_BUILD_IMAGES - (value?.images.length ?? 0);
  const place = value?.markerId ?? marker ?? "";
  // a place or a project chosen earlier stays in the list even if it is not among the player's own
  const places =
    value?.place && !markers.some((m) => m.id === value.markerId)
      ? [value.place, ...markers]
      : markers;
  const works =
    value?.project && !projects.some((p) => p.id === value.project!.id)
      ? [value.project, ...projects]
      : projects;
  return (
    <>
      <label className={label}>
        Название
        <input
          name="title"
          required
          minLength={3}
          maxLength={120}
          defaultValue={value?.title}
          className={field}
        />
      </label>
      {room > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="font-medium">Снимки</p>
          <ImagePicker max={room} />
        </div>
      )}
      <label className={label}>
        Рассказ, по желанию
        <textarea
          name="description"
          rows={3}
          maxLength={2000}
          defaultValue={value?.description}
          className={field}
        />
      </label>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <label className={label}>
          Категория
          <select
            name="category"
            defaultValue={value?.category ?? "home"}
            className={field}
          >
            {Object.entries(BUILD_CATEGORIES).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Место
          <select name="marker_id" defaultValue={place} className={field}>
            <option value="">Не указывать</option>
            {places.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <span className="text-ink-muted text-sm font-normal">
            Здесь ваши метки с карты. Место увидят те, кому видна сама метка.
          </span>
        </label>
        {works.length > 0 && (
          <label className={label}>
            Проект
            <select
              name="project_id"
              defaultValue={value?.project?.id ?? ""}
              className={field}
            >
              <option value="">Без проекта</option>
              {works.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </>
  );
}
