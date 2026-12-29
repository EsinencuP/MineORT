import Link from "next/link";
import { followAction } from "@/app/actions/discussions";
import {
  deletePostAction,
  editPostAction,
  pinPostAction,
  reportPostAction,
} from "@/app/actions/social";
import { MinecraftAvatar } from "@/components/portal/minecraft-avatar";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { Menu, type MenuEntry } from "@/components/ui/menu";
import { StatusBadge } from "@/components/ui/status-badge";
import type { LinkCard } from "@/lib/social/linked";
import type { FeedPost } from "@/lib/social/store";
import type { Viewer } from "@/lib/social/viewer";
import { LinkedCard } from "./linked-card";
import { PendingButton } from "./pending-button";
import { RichText } from "./rich-text";
import { BookmarkButton, LikeButton } from "./toggles";

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Chisinau",
  }).format(new Date(iso));

/** In the feed a post shows this many pictures; all of them are on its own page. */
const PICTURES = 4;

/** Everything done rarely with a post. */
function menuOf(
  post: FeedPost,
  viewer: Viewer,
  back: string,
  advanced: boolean,
): MenuEntry[] {
  const canInteract = viewer.cls !== "guest" && viewer.cls !== "restricted";
  const fields = { post_id: post.id, return_to: back };
  const hidden = (to = back) => (
    <>
      <input type="hidden" name="post_id" value={post.id} />
      <input type="hidden" name="return_to" value={to} />
    </>
  );
  const site = process.env.APP_URL?.replace(/\/$/, "");
  const entries: (MenuEntry | false | undefined | "")[] = [
    advanced &&
      site && {
        label: "Поделиться",
        icon: "share",
        external: true,
        href: `https://t.me/share/url?url=${encodeURIComponent(`${site}/social/post/${post.id}`)}`,
      },
    advanced &&
      canInteract &&
      !post.mine && {
        label: post.followingAuthor
          ? "Отписаться от автора"
          : "Подписаться на автора",
        icon: post.followingAuthor ? "bell-off" : "bell",
        action: followAction,
        fields: {
          type: "author",
          target: post.author.id,
          return_to: back,
          remove: post.followingAuthor ? "1" : "0",
        },
      },
    post.mine &&
      viewer.canPublish && {
        label: "Изменить",
        icon: "edit",
        dialog: (
          <form action={editPostAction} className="flex flex-col gap-3">
            {hidden()}
            <textarea
              aria-label="Текст публикации"
              name="body"
              required
              maxLength={2000}
              rows={7}
              defaultValue={post.body}
              className="field"
            />
            <PendingButton className="self-end">Сохранить</PendingButton>
          </form>
        ),
      },
    viewer.canModerate &&
      post.kind === "news" && {
        label: post.pinned ? "Открепить" : "Закрепить",
        icon: "tack",
        action: pinPostAction,
        fields: { ...fields, pin: post.pinned ? "0" : "1" },
      },
    canInteract &&
      !post.mine && {
        label: "Пожаловаться",
        icon: "flag",
        dialog: (
          <form action={reportPostAction} className="flex flex-col gap-3">
            {hidden()}
            <label className="flex flex-col gap-1.5 font-medium">
              Что не так?
              <textarea
                name="reason"
                required
                minLength={3}
                maxLength={500}
                rows={3}
                className="field font-normal"
              />
            </label>
            <PendingButton className="self-end">Отправить жалобу</PendingButton>
          </form>
        ),
      },
    (post.mine || viewer.canModerate) && {
      label: "Удалить",
      icon: "trash",
      danger: true,
      dialog: (
        <form action={deletePostAction} className="flex flex-col gap-3">
          {/* the page of the post itself is gone after the deletion */}
          {hidden(back.startsWith("/social/post/") ? "/social" : back)}
          <p>Запись исчезнет сразу, снимки удалятся через 30 дней.</p>
          {!post.mine && (
            <label className="flex flex-col gap-1.5 font-medium">
              Причина
              <input
                name="reason"
                required
                minLength={3}
                className="field min-h-11 font-normal"
              />
            </label>
          )}
          <PendingButton
            variant="danger"
            pendingText="Удаляем…"
            className="self-end"
          >
            Удалить публикацию
          </PendingButton>
        </form>
      ),
    },
  ];
  return entries.filter((entry) => !!entry);
}

export function PostCard({
  post,
  viewer,
  back,
  advanced = false,
  about = null,
}: {
  post: FeedPost;
  viewer: Viewer;
  back: string;
  advanced?: boolean;
  /** The object of the site the post is about. */
  about?: LinkCard | null;
}) {
  const canInteract = viewer.cls !== "guest" && viewer.cls !== "restricted";
  const here = `/social/post/${post.id}`;
  const ownPage = back.startsWith(here);
  const short = advanced && !ownPage;
  const pictures = short ? post.images.slice(0, PICTURES) : post.images;
  const more = post.images.length - pictures.length;
  const long = short && (post.body.length > 480 || /(\n.*){8}/.test(post.body));
  return (
    <Card
      id={`post-${post.id}`}
      className="flex scroll-mt-24 flex-col gap-3 pb-2 sm:pb-2"
      data-post-id={post.id}
    >
      <header className="flex items-center gap-3">
        <MinecraftAvatar nick={post.author.nick} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">
            {post.author.nick ? (
              <Link
                href={`/players/${encodeURIComponent(post.author.nick)}`}
                className="underline-offset-4 hover:underline"
              >
                {post.author.name}
              </Link>
            ) : (
              post.author.name
            )}
          </p>
          <p className="text-ink-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {short ? (
              <Link
                href={here}
                className="inline-flex min-h-6 items-center hover:underline"
              >
                <time dateTime={post.createdAt}>{fmt(post.createdAt)}</time>
              </Link>
            ) : (
              <time dateTime={post.createdAt}>{fmt(post.createdAt)}</time>
            )}
            {post.editedAt && <span>изменено</span>}
            {post.kind === "news" && (
              <StatusBadge tone="info">Новость</StatusBadge>
            )}
            {post.pinned && <StatusBadge tone="warn">Закреплено</StatusBadge>}
            {post.visibility === "private" && (
              <StatusBadge>Только я</StatusBadge>
            )}
          </p>
        </div>
        <Menu
          label="Действия с записью"
          entries={menuOf(post, viewer, back, advanced)}
          className="-mr-2 self-start"
        />
      </header>

      <div>
        <p
          className={`max-w-[68ch] text-[1.0625rem] leading-7 break-words whitespace-pre-line ${long ? "line-clamp-6" : ""}`}
        >
          <RichText body={post.body} />
        </p>
        {long && (
          <Link
            href={here}
            className="text-brand-700 inline-flex min-h-11 items-center font-semibold"
          >
            Читать полностью
          </Link>
        )}
      </div>

      {pictures.length > 0 && (
        <ul
          className={`grid gap-2 ${pictures.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}
        >
          {pictures.map((img, n) => (
            <li key={img.id} className="rounded-btn overflow-hidden">
              <a
                href={`/api/media/${img.id}`}
                target="_blank"
                rel="noreferrer"
                className="relative block"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/media/${img.id}?size=thumb`}
                  alt={img.caption || "Открыть изображение к публикации"}
                  width={img.width}
                  height={img.height}
                  loading="lazy"
                  className={`bg-well w-full object-cover ${pictures.length === 1 ? "max-h-[26rem]" : "aspect-[4/3]"}`}
                />
                {more > 0 && n === pictures.length - 1 && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/60 text-2xl font-semibold text-white">
                    +{more}
                  </span>
                )}
              </a>
              {img.caption && (
                <p className="text-ink-muted py-1 text-sm break-words">
                  {img.caption}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      {about && (
        <LinkedCard card={about} back={back} anchor={`&post=${post.id}`} />
      )}

      <footer className="-mx-3 flex items-center gap-1">
        {canInteract ? (
          <LikeButton
            type="post"
            id={post.id}
            likes={post.likes}
            liked={post.liked}
            back={back}
          />
        ) : (
          <span
            role="img"
            aria-label={`Нравится, ${post.likes}`}
            className="text-ink-muted inline-flex min-h-11 items-center gap-2 px-3 tabular-nums"
          >
            <Icon name="heart" size={24} />
            {post.likes > 0 && post.likes}
          </span>
        )}
        {advanced && (
          <Link
            href={`${here}#comments`}
            aria-label={`Комментарии, ${post.comments}`}
            title="Комментарии"
            className="text-ink-muted hover:bg-well hover:text-ink rounded-btn inline-flex min-h-11 min-w-11 items-center justify-center gap-2 px-3 font-medium tabular-nums"
          >
            <Icon name="comment" size={24} />
            {post.comments > 0 && (
              <span className="text-ink">{post.comments}</span>
            )}
          </Link>
        )}
        {advanced && canInteract && (
          <div className="ml-auto">
            <BookmarkButton
              type="post"
              id={post.id}
              saved={post.bookmarked}
              back={back}
            />
          </div>
        )}
      </footer>
    </Card>
  );
}
