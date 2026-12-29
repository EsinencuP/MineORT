import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { safely } from "@/lib/safe";
import { shortDate } from "@/lib/site/dates";
import type { LinkedRef } from "@/lib/social/linked";
import { postsAbout, type FeedPost } from "@/lib/social/store";
import type { Viewer } from "@/lib/social/viewer";

/** The page to write a post about this object. */
export const tellHref = (path: string) =>
  `/social?about=${encodeURIComponent(path)}#post-body`;

export function AboutPostsView({
  posts,
  path,
  canTell,
}: {
  posts: Pick<FeedPost, "id" | "author" | "createdAt" | "body" | "images">[];
  path: string;
  canTell: boolean;
}) {
  if (!posts.length && !canTell) return null;
  return (
    <section aria-labelledby="in-feed">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="in-feed" className="text-lg">
          В ленте
        </h2>
        {canTell && (
          <ButtonLink
            href={tellHref(path)}
            variant="secondary"
            className="min-h-11 px-4 text-sm"
          >
            Рассказать в ленте
          </ButtonLink>
        )}
      </div>
      {posts.length ? (
        <ul className="border-line bg-surface divide-line rounded-card divide-y border">
          {posts.map((post) => (
            <li key={post.id}>
              <Link
                href={`/social/post/${post.id}`}
                className="hover:bg-well flex min-h-14 items-center gap-3 px-4 py-2.5"
              >
                <span className="min-w-0 flex-1">
                  <span className="text-ink-muted block text-sm">
                    {post.author.name}, {shortDate(post.createdAt)}
                  </span>
                  <span className="line-clamp-2 break-words">{post.body}</span>
                </span>
                {post.images[0] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/media/${post.images[0].id}?size=thumb`}
                    alt=""
                    loading="lazy"
                    className="h-14 w-20 shrink-0 rounded-md object-cover"
                  />
                )}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted">Об этом ещё никто не рассказывал.</p>
      )}
    </section>
  );
}

/** Posts of the feed about an event, a project or a build, on the page of that object. */
export async function AboutPosts({
  viewer,
  about,
  path,
}: {
  viewer: Viewer;
  about: LinkedRef;
  path: string;
}) {
  const posts = await safely(
    "posts about",
    () => postsAbout(viewer, about),
    [],
  );
  return (
    <AboutPostsView posts={posts} path={path} canTell={viewer.canPublish} />
  );
}
