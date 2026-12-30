import { Disclosure } from "@/components/ui/disclosure";
import type { ProjectDetail } from "@/lib/projects/store";
import { ProjectPlace } from "./project-place";

const field = "field min-h-11 w-full";

/** Fields shared by the create form and the author's edit form. */
export function ProjectFields({
  value,
  title,
  covers,
  map,
  idPrefix = "p",
}: {
  value?: Partial<ProjectDetail>;
  /** Typed already in the form of an event. */
  title?: string;
  /** The author's public gallery images to choose a cover from. */
  covers: { id: string; caption: string }[];
  /** The map is open, so the place can be chosen there. */
  map: boolean;
  idPrefix?: string;
}) {
  const id = (n: string) => `${idPrefix}-${n}`;
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id("title")} className="font-medium">
          Название
        </label>
        <input
          id={id("title")}
          name="title"
          required
          minLength={3}
          maxLength={120}
          defaultValue={value?.title ?? title}
          className={field}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id("desc")} className="font-medium">
          Описание
        </label>
        <textarea
          id={id("desc")}
          name="description"
          rows={4}
          maxLength={2000}
          defaultValue={value?.description}
          placeholder="Что строим, зачем и как будем работать"
          className="field"
        />
      </div>
      <Disclosure label="Место, обложка, число помощников" open={!!value}>
        <div className="flex flex-col gap-4">
          <ProjectPlace value={value} map={map} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={id("max")} className="font-medium">
                Сколько помощников нужно
              </label>
              <input
                id={id("max")}
                name="max_supporters"
                type="number"
                min={1}
                max={500}
                defaultValue={value?.maxSupporters ?? undefined}
                className={field}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={id("cover")} className="font-medium">
                Обложка из моей галереи
              </label>
              <select
                id={id("cover")}
                name="cover_media_id"
                defaultValue={value?.coverMediaId ?? ""}
                className={field}
              >
                <option value="">Без обложки</option>
                {covers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.caption || "Без подписи"}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </Disclosure>
    </>
  );
}
