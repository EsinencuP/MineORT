import Link from "next/link";
import { publishPostAction } from "@/app/actions/social";
import { PlaceField } from "@/components/map/place-field";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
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
  nick,
  places = false,
}: {
  viewer: Viewer;
  gallery: GalleryItem[];
  back: string;
  advanced?: boolean;
  published?: boolean;
  /** Written from the page of an event, a project, a build or a place. */
  about?: LinkCard | null;
  /** Whose face stands beside the text. */
  nick: string | null;
  /** The map is open here, so a post can point at a place. */
  places?: boolean;
}) {
  return (
    <form action={publishPostAction} className="flex flex-col gap-3">
      <input type="hidden" name="return_to" value={back} />
      <div className="flex items-start gap-3">
        <MinecraftAvatar nick={nick} size={44} className="max-sm:hidden" />
        <DraftText
          key={String(published)}
          user={viewer.userId ?? "guest"}
          published={published}
        />
      </div>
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
      <div className="flex flex-wrap items-center gap-2">
        <ImagePicker max={10} hint={false} inRow />
        {places && !about && <PlaceField name="linked" link label="Место" />}
        <select
          name="visibility"
          aria-label="Кто увидит"
          className="field min-h-11 w-auto! rounded-full! font-semibold"
        >
          <option value="public">Видят все</option>
          <option value="private">Только я</option>
        </select>
        <PendingButton
          pendingText="Публикуем…"
          className="ml-auto rounded-full! px-6"
        >
          Опубликовать
        </PendingButton>
      </div>
      {(viewer.canModerate || gallery.length > 0) && (
        <Disclosure label="Ещё">
          <div className="flex flex-col gap-3">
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
      )}
    </form>
  );
}
