"use client";

import { useOptimistic } from "react";
import { likeBuildAction } from "@/app/actions/builds";
import { bookmarkAction } from "@/app/actions/discussions";
import { likePostAction } from "@/app/actions/social";
import { Icon } from "@/components/ui/icon";

const LOOK =
  "hover:bg-well rounded-btn inline-flex min-h-11 min-w-11 items-center justify-center gap-2 px-3 text-base font-medium tabular-nums transition-colors";

/** The heart answers at once; the server confirms it a moment later. */
export function LikeButton({
  type,
  id,
  likes,
  liked,
  back,
}: {
  type: "post" | "build";
  id: string;
  likes: number;
  liked: boolean;
  back: string;
}) {
  const [now, flip] = useOptimistic({ likes, liked }, (was) => ({
    liked: !was.liked,
    likes: was.likes + (was.liked ? -1 : 1),
  }));
  return (
    <form
      action={async (form) => {
        flip(null);
        await (type === "post" ? likePostAction : likeBuildAction)(form);
      }}
    >
      <input type="hidden" name={`${type}_id`} value={id} />
      <input type="hidden" name="return_to" value={back} />
      <button
        aria-pressed={now.liked}
        aria-label={`Нравится, ${now.likes}`}
        title="Нравится"
        className={`${LOOK} ${now.liked ? "text-danger" : "text-ink-muted hover:text-ink"}`}
      >
        <Icon name="heart" size={24} filled={now.liked} />
        {now.likes > 0 && <span className="text-ink">{now.likes}</span>}
      </button>
    </form>
  );
}

export function BookmarkButton({
  type,
  id,
  saved,
  back,
}: {
  type: "media" | "post" | "build";
  id: string;
  saved: boolean;
  back: string;
}) {
  const [kept, flip] = useOptimistic(saved, (was) => !was);
  return (
    <form
      action={async (form) => {
        flip(null);
        await bookmarkAction(form);
      }}
    >
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="target" value={id} />
      <input type="hidden" name="return_to" value={back} />
      <input type="hidden" name="remove" value={saved ? "1" : "0"} />
      <button
        aria-pressed={kept}
        aria-label="В закладках"
        title={kept ? "Убрать из закладок" : "В закладки"}
        className={`${LOOK} ${kept ? "text-brand-700" : "text-ink-muted hover:text-ink"}`}
      >
        <Icon name="bookmark" size={24} filled={kept} />
      </button>
    </form>
  );
}
