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

/** The feed starts under the filters. Publishing and world updates share the side column. */
export function FeedFrame({
  header,
  posting,
  now,
  children,
}: {
  header: ReactNode;
  posting?: ReactNode;
  now: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="@container/feed mx-auto w-full max-w-6xl">
      <div className="mx-auto grid max-w-3xl items-start gap-4 @min-[46rem]/feed:max-w-none @min-[46rem]/feed:grid-cols-[minmax(0,1fr)_clamp(18rem,31cqw,21rem)] @min-[46rem]/feed:gap-6">
        <header className="min-w-0 @min-[46rem]/feed:col-span-2">
          {header}
        </header>
        <div className="contents @min-[46rem]/feed:col-start-2 @min-[46rem]/feed:row-start-2 @min-[46rem]/feed:flex @min-[46rem]/feed:min-w-0 @min-[46rem]/feed:flex-col @min-[46rem]/feed:gap-4">
          {posting}
          <div className="order-last grid min-w-0 gap-4 empty:hidden">
            {now}
          </div>
        </div>
        <section
          aria-label="Записи ленты"
          className="flex min-w-0 flex-col gap-4 @min-[46rem]/feed:col-start-1 @min-[46rem]/feed:row-start-2"
        >
          {children}
        </section>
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
