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
const LINES_TOGETHER = 4;

/** The feed with the world beside it; on a narrow screen the world is a row under the title. */
export function FeedFrame({
  header,
  now,
  children,
}: {
  header: ReactNode;
  now: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-x-8 gap-y-5 xl:max-w-6xl xl:grid-cols-[minmax(0,1fr)_300px] xl:grid-rows-[auto_1fr]">
      <header className="min-w-0">{header}</header>
      <div className="min-w-0 empty:hidden xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:mt-2">
        {now}
      </div>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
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
            <p className="text-ink-muted mb-2 flex items-baseline justify-between gap-3 text-sm">
              <span>Тем временем в мире</span>
              {entry.lines.length > LINES_TOGETHER && (
                <Link
                  href="/social/chronicle"
                  className="text-brand-700 underline underline-offset-4"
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
