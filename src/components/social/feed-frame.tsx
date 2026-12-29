import Link from "next/link";
import type { ReactNode } from "react";
import { ChronicleLines } from "@/components/community/chronicle-lines";
import type { ChronicleLine } from "@/lib/community/chronicle";
import type { LinkCard } from "@/lib/social/linked";
import type { FeedPost } from "@/lib/social/store";
import type { Viewer } from "@/lib/social/viewer";
import type { Entry } from "@/lib/social/weave";
import { PostCard } from "./post-card";

/** More lines of the chronicle in a row than this hide the posts. */
const LINES_TOGETHER = 3;

/** The posts in the middle, the world beside them; on a phone the world is one row over the posts. */
export function FeedFrame({
  now,
  tags,
  children,
}: {
  now: ReactNode;
  tags: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="@container/feed mx-auto w-full max-w-6xl">
      <div className="feed-frame">
        <div className="feed-now">{now}</div>
        <section
          aria-label="Записи ленты"
          className="feed-posts flex min-w-0 flex-col gap-4"
        >
          {children}
        </section>
        <div className="feed-tags">{tags}</div>
      </div>
    </div>
  );
}

/** Posts of people, and between them what the world did by itself. */
export function FeedList({
  entries,
  cards,
  viewer,
  back,
  advanced,
}: {
  entries: Entry<FeedPost, ChronicleLine>[];
  /** What each post is about, by its id. */
  cards: Map<string, LinkCard | null>;
  viewer: Viewer;
  back: string;
  advanced: boolean;
}) {
  return (
    <ol className="flex flex-col gap-4">
      {entries.map((entry) =>
        "post" in entry ? (
          <li key={entry.post.id}>
            <PostCard
              post={entry.post}
              viewer={viewer}
              back={back}
              advanced={advanced}
              about={cards.get(entry.post.id)}
            />
          </li>
        ) : (
          <li key={`world-${entry.lines[0].at}`}>
            <p className="mb-1.5 flex items-center justify-between gap-3">
              <span className="text-ink-muted">Тем временем в мире</span>
              {entry.lines.length > LINES_TOGETHER && (
                <Link
                  href="/social/chronicle"
                  className="text-brand-700 inline-flex min-h-11 items-center font-semibold"
                >
                  Ещё {entry.lines.length - LINES_TOGETHER}
                </Link>
              )}
            </p>
            <ChronicleLines lines={entry.lines.slice(0, LINES_TOGETHER)} />
          </li>
        ),
      )}
    </ol>
  );
}
