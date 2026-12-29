import Link from "next/link";
import { publishPostAction } from "@/app/actions/social";
import { Disclosure } from "@/components/ui/disclosure";
import type { GalleryItem } from "@/lib/social/gallery";
import type { LinkCard } from "@/lib/social/linked";
import type { Viewer } from "@/lib/social/viewer";
import { DraftText } from "./draft-text";
import { ImagePicker } from "./image-picker";
import { LinkedCard } from "./linked-card";
import { PendingButton } from "./pending-button";

/** New post: text, pictures, the button. What is needed rarely is behind «Ещё». */
export function Composer({
  viewer,
  gallery,
  back,
  advanced = false,
  published = false,
  about = null,
}: {
  viewer: Viewer;
  gallery: GalleryItem[];
  back: string;
  advanced?: boolean;
  published?: boolean;
  /** Written from the page of an event, a project, a build or a place. */
  about?: LinkCard | null;
}) {
  return (
    <form action={publishPostAction} className="flex flex-col gap-3">
      <input type="hidden" name="return_to" value={back} />
      <DraftText
        key={String(published)}
        user={viewer.userId ?? "guest"}
        published={published}
      />
      {about && (
        <div className="flex flex-col gap-1">
          <input type="hidden" name="linked" value={about.href} />
          <LinkedCard card={about} back={back} />
          <Link
            href={back}
            className="text-brand-700 inline-flex min-h-11 w-fit items-center font-semibold"
          >
            Не прикреплять
          </Link>
        </div>
      )}
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <ImagePicker max={10} hint={false} />
        </div>
        <PendingButton pendingText="Публикуем…">Опубликовать</PendingButton>
      </div>
      <Disclosure label="Ещё">
        <div className="flex flex-col gap-3">
          <fieldset className="flex flex-wrap items-center gap-x-5">
            <legend className="font-medium">Кто увидит</legend>
            <label className="flex min-h-11 items-center gap-2.5">
              <input
                type="radio"
                name="visibility"
                value="public"
                defaultChecked
              />
              Все
            </label>
            <label className="flex min-h-11 items-center gap-2.5">
              <input type="radio" name="visibility" value="private" />
              Только я
            </label>
          </fieldset>
          {viewer.canModerate && (
            <fieldset className="flex flex-wrap items-center gap-x-5">
              <legend className="font-medium">От имени сервера</legend>
              <label className="flex min-h-11 items-center gap-2.5">
                <input type="checkbox" name="kind" value="news" />
                Официальная новость
              </label>
              <label className="flex min-h-11 items-center gap-2.5">
                <input type="checkbox" name="pinned" />
                Закрепить
              </label>
              {advanced && (
                <label className="flex min-h-11 items-center gap-2.5">
                  <input type="checkbox" name="announce" />
                  Уведомить всех
                </label>
              )}
            </fieldset>
          )}
          {gallery.length > 0 && (
            <fieldset>
              <legend className="mb-1.5 font-medium">Из моей галереи</legend>
              <ul className="grid max-h-64 grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2 overflow-y-auto p-0.5">
                {gallery.map((g) => (
                  <li key={g.id}>
                    <label className="has-[:checked]:ring-brand-600 has-[:focus-visible]:outline-brand-600 rounded-btn relative block cursor-pointer overflow-hidden has-[:checked]:ring-3 has-[:focus-visible]:outline-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/media/${g.id}?size=thumb`}
                        alt={g.caption || "Снимок из галереи"}
                        loading="lazy"
                        className="aspect-square w-full object-cover"
                      />
                      <input
                        type="checkbox"
                        name="gallery_media"
                        value={g.id}
                        className="absolute top-2 left-2"
                      />
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
        </div>
      </Disclosure>
    </form>
  );
}
