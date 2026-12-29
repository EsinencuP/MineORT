export type Entry<P, L> = { post: P } | { lines: L[] };

/**
 * One story out of two lists, both newest first: what happened in the world between two posts stands
 * between them. Pinned posts stay on top. Lines past the edges of this page are left to other pages.
 */
export function weave<
  P extends { pinned: boolean; createdAt: string },
  L extends { at: string },
>(posts: P[], lines: L[], edges: { first: boolean; last: boolean }) {
  const pinned = posts.filter((p) => p.pinned);
  const rest = posts.filter((p) => !p.pinned);
  const time = (iso: string) => Date.parse(iso);
  const out: Entry<P, L>[] = pinned.map((post) => ({ post }));
  let left = [...lines];
  rest.forEach((post, n) => {
    const newer = left.filter((l) => time(l.at) > time(post.createdAt));
    left = left.slice(newer.length);
    if (newer.length && (n > 0 || edges.first)) out.push({ lines: newer });
    out.push({ post });
  });
  if (left.length && edges.last && (rest.length || edges.first))
    out.push({ lines: left });
  return out;
}
