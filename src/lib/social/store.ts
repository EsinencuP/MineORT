import "server-only";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/supabase-admin";
import { authorsOf } from "./authors";
import { SocialError } from "./errors";
import {
  MAX_IMAGES_PER_POST,
  detachMedia,
  discardUnpublishedMedia,
  ingestUploads,
  type MediaRow,
} from "./media";
import { removeBuild } from "./builds";
import { moderateMedia } from "./gallery";
import { canSeePost, type Viewer } from "./viewer";
import { discussionsEnabled } from "@/lib/community/discussions";
import { likeTerm } from "@/lib/admin/players";
import type { NameLook } from "@/lib/community/achievements";
import { EVENT_ID } from "./events";
import { linkCard, type LinkedRef } from "./linked";
import { piecesOf, tagsIn } from "./rich-text";

export const PAGE_SIZE = 20;
export type FeedFilter = "all" | "news" | "posts" | "following";

export type FeedPost = {
  id: string;
  kind: "post" | "news";
  body: string;
  visibility: string;
  pinned: boolean;
  createdAt: string;
  editedAt: string | null;
  author: { id: string; name: string; nick: string | null; look?: NameLook };
  images: { id: string; width: number; height: number; caption: string }[];
  likes: number;
  liked: boolean;
  mine: boolean;
  comments: number;
  linked: LinkedRef | null;
  followingAuthor: boolean;
  bookmarked: boolean;
};

async function withinLimit(key: string, windowSeconds: number, limit: number) {
  const { data, error } = await db().rpc("hit_rate_limit", {
    p_key: key,
    p_window_seconds: windowSeconds,
    p_limit: limit,
  });
  if (error) throw new Error(`hit_rate_limit: ${error.message}`);
  return data === true;
}

/** Turns raw post rows into cards: authors, images, reaction counts. */
async function hydrate(
  rows: Record<string, unknown>[],
  viewer: Viewer,
): Promise<FeedPost[]> {
  const ids = rows.map((r) => r.id as string);
  const authorIds = [...new Set(rows.map((r) => r.author_id as string))];
  const advanced = discussionsEnabled();
  const [authors, atts, likes, comments, follows, bookmarks] =
    await Promise.all([
      authorsOf(authorIds),
      ids.length
        ? db()
            .from("media_attachments")
            .select(
              "target_id, position, caption, media:media_id (id, width, height, visibility, uploader_id, deleted_at, moderation_status)",
            )
            .eq("target_type", "post")
            .in("target_id", ids)
            .order("position")
        : Promise.resolve({ data: [] }),
      ids.length
        ? db()
            .from("reactions")
            .select("post_id, user_id")
            .eq("kind", "like")
            .in("post_id", ids)
        : Promise.resolve({ data: [] }),
      advanced && ids.length
        ? db()
            .from("community_comments")
            .select("target_id")
            .eq("target_type", "post")
            .is("hidden_at", null)
            .in("target_id", ids)
        : Promise.resolve({ data: [] }),
      advanced && viewer.userId && ids.length
        ? db()
            .from("community_follows")
            .select("target_id")
            .eq("user_id", viewer.userId)
            .eq("target_type", "author")
            .in("target_id", authorIds)
        : Promise.resolve({ data: [] }),
      advanced && viewer.userId && ids.length
        ? db()
            .from("community_bookmarks")
            .select("target_id")
            .eq("user_id", viewer.userId)
            .eq("target_type", "post")
            .in("target_id", ids)
        : Promise.resolve({ data: [] }),
    ]);
  const imagesOf = new Map<string, FeedPost["images"]>();
  for (const a of (atts.data ?? []) as unknown as {
    target_id: string;
    caption: string | null;
    media: {
      id: string;
      width: number;
      height: number;
      visibility: string;
      uploader_id: string;
      deleted_at: string | null;
      moderation_status: string;
    } | null;
  }[]) {
    if (
      !a.media ||
      a.media.deleted_at ||
      a.media.moderation_status !== "approved" ||
      (a.media.visibility !== "public" &&
        a.media.uploader_id !== viewer.userId &&
        !viewer.canModerate)
    )
      continue;
    const list = imagesOf.get(a.target_id) ?? [];
    list.push({
      id: a.media.id,
      width: a.media.width,
      height: a.media.height,
      caption: a.caption ?? "",
    });
    imagesOf.set(a.target_id, list);
  }
  const count = (rows: { id: string }[]) => {
    const by = new Map<string, number>();
    for (const { id } of rows) by.set(id, (by.get(id) ?? 0) + 1);
    return by;
  };
  const likeRows = (likes.data ?? []).map((row) => ({
    id: row.post_id as string,
    mine: row.user_id === viewer.userId,
  }));
  const likesOf = count(likeRows);
  const liked = new Set(
    likeRows.filter((row) => row.mine).map((row) => row.id),
  );
  const commentsOf = count(
    (comments.data ?? []).map((row) => ({ id: row.target_id as string })),
  );
  const followedAuthors = new Set(
    (follows.data ?? []).map((row) => row.target_id),
  );
  const bookmarkedPosts = new Set(
    (bookmarks.data ?? []).map((row) => row.target_id),
  );
  return rows.map((r) => {
    const images = imagesOf.get(r.id as string) ?? [];
    const cover = images.findIndex((image) => image.id === r.cover_media_id);
    if (cover > 0) images.unshift(...images.splice(cover, 1));
    return {
      id: r.id as string,
      kind: r.kind as "post" | "news",
      body: r.body as string,
      visibility: r.visibility as string,
      pinned: r.pinned as boolean,
      createdAt: r.created_at as string,
      editedAt: (r.edited_at as string | null) ?? null,
      author: authors.get(r.author_id as string) ?? {
        id: r.author_id as string,
        name: "Игрок",
        nick: null,
      },
      images,
      likes: likesOf.get(r.id as string) ?? 0,
      liked: liked.has(r.id as string),
      comments: commentsOf.get(r.id as string) ?? 0,
      mine: r.author_id === viewer.userId,
      linked:
        r.linked_type && r.linked_id
          ? ({ type: r.linked_type, id: r.linked_id } as FeedPost["linked"])
          : null,
      followingAuthor: followedAuthors.has(r.author_id as string),
      bookmarked: bookmarkedPosts.has(r.id as string),
    };
  });
}

// hydrate projects both the base and expanded schemas onto the public card shape.
const POST_CARD_COLUMNS = "*";

export async function getFeedPost(viewer: Viewer, id: string) {
  if (!EVENT_ID.test(id)) return null;
  const { data, error } = await db()
    .from("posts")
    .select(POST_CARD_COLUMNS)
    .eq("id", id)
    .eq("moderation_status", "approved")
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(`post lookup: ${error.message}`);
  if (!data || !canSeePost(viewer, data)) return null;
  return (await hydrate([data], viewer))[0];
}

/** The posts this viewer is allowed to see (SC-SOC-06): the filter is applied in the query. */
function visiblePosts(viewer: Viewer, columns: string) {
  const q = db()
    .from("posts")
    .select(columns)
    .eq("moderation_status", "approved")
    .is("deleted_at", null);
  if (viewer.cls === "guest")
    return q.eq("kind", "news").eq("visibility", "public");
  if (viewer.cls === "member" || viewer.cls === "staff")
    return q.or(
      `visibility.eq.public,and(visibility.eq.private,author_id.eq.${viewer.userId})`,
    );
  return q.eq("visibility", "public");
}

/** The latest posts about an object of the site: the other end of the link in a post. */
export async function postsAbout(viewer: Viewer, about: LinkedRef, limit = 3) {
  if (!discussionsEnabled() || !EVENT_ID.test(about.id)) return [];
  const { data, error } = await visiblePosts(viewer, POST_CARD_COLUMNS)
    .eq("linked_type", about.type)
    .eq("linked_id", about.id)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`posts about: ${error.message}`);
  return hydrate(data as unknown as Record<string, unknown>[], viewer);
}

/** The tags people use now, the most used first. */
export async function popularTags(viewer: Viewer, limit = 8) {
  const { data, error } = await visiblePosts(viewer, "body")
    .like("body", "%#%")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`tags: ${error.message}`);
  const uses = new Map<string, number>();
  for (const { body } of data as unknown as { body: string }[])
    for (const tag of tagsIn(body)) uses.set(tag, (uses.get(tag) ?? 0) + 1);
  return [...uses]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([tag, posts]) => ({ tag, posts }));
}

/** The feed, newest first after the pinned posts; with a tag, only the posts that have it. */
export async function listFeed(
  viewer: Viewer,
  filter: FeedFilter,
  page = 0,
  tag: string | null = null,
): Promise<{ posts: FeedPost[]; hasMore: boolean }> {
  let q = visiblePosts(viewer, POST_CARD_COLUMNS);
  if (filter === "news") q = q.eq("kind", "news");
  if (filter === "posts") q = q.eq("kind", "post");
  if (tag) q = q.ilike("body", `%#${likeTerm(tag)}%`);
  const from = page * PAGE_SIZE;
  if (filter === "following") {
    if (!viewer.userId || !discussionsEnabled())
      return { posts: [], hasMore: false };
    const { data, error } = await db()
      .rpc("community_followed_posts", { p_user: viewer.userId })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, from + PAGE_SIZE);
    if (error?.code === "PGRST202") return { posts: [], hasMore: false };
    if (error) throw new Error(`subscriptions feed: ${error.message}`);
    return {
      posts: await hydrate(data.slice(0, PAGE_SIZE), viewer),
      hasMore: data.length > PAGE_SIZE,
    };
  }
  const { data, error } = await q
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE); // one extra row tells whether there is a next page
  if (error) throw new Error(`feed: ${error.message}`);
  const rows = data as unknown as Record<string, unknown>[];
  return {
    posts: await hydrate(
      rows
        .slice(0, PAGE_SIZE)
        // the query also finds longer tags that start the same way
        .filter((row) => !tag || tagsIn(row.body as string).includes(tag)),
      viewer,
    ),
    hasMore: rows.length > PAGE_SIZE,
  };
}

/** Players marked with @nick in a public post get a notification, except the author. */
async function tellMentioned(viewer: Viewer, postId: string, body: string) {
  const nicks = [
    ...new Set(
      piecesOf(body)
        .filter((p) => p.kind === "player")
        .map((p) => p.text.slice(1).toLowerCase()),
    ),
  ].slice(0, 10);
  if (!nicks.length || !discussionsEnabled()) return;
  // "_" matches any character here, so the names are compared once more below
  const { data, error } = await db()
    .from("minecraft_identities")
    .select("user_id, nickname")
    .eq("binding_status", "confirmed")
    .neq("user_id", viewer.userId!)
    .or(nicks.map((nick) => `nickname.ilike.${nick}`).join(","));
  if (error) throw new Error(`mentioned players: ${error.message}`);
  await Promise.all(
    data
      .filter((row) => nicks.includes((row.nickname as string).toLowerCase()))
      .map(async (row) => {
        const told = await db().rpc("queue_community_notification", {
          p_user: row.user_id,
          p_category: "social",
          p_kind: "comment_reply",
          p_target_type: "post",
          p_target_id: postId,
          p_key: `mention:${postId}`,
        });
        if (told.error) throw new Error(`mention: ${told.error.message}`);
      }),
  );
}

/** Latest official news for the dashboard (public, no personal data). */
export async function latestNews(limit = 4) {
  const { data } = await db()
    .from("posts")
    .select("id, body, created_at")
    .eq("kind", "news")
    .eq("visibility", "public")
    .eq("moderation_status", "approved")
    .is("deleted_at", null)
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as { id: string; body: string; created_at: string }[];
}

export type NewPost = {
  body: string;
  kind: "post" | "news";
  visibility: "public" | "private";
  pinned: boolean;
  /** Important news: every player gets a notification. */
  announce?: boolean;
  incomingPaths: string[];
  galleryMediaIds: string[];
  linked?: FeedPost["linked"];
  coverPosition?: number;
  captions?: string[];
};

export async function createPost(viewer: Viewer, input: NewPost) {
  if (!viewer.userId || !viewer.canPublish)
    throw new SocialError("post_forbidden");
  const body = input.body.trim();
  if (body.length < 1 || body.length > 2000)
    throw new SocialError("post_empty");
  if (input.kind === "news" && !viewer.canModerate)
    throw new SocialError("news_forbidden");
  const kind = input.kind;
  const visibility = kind === "news" ? "public" : input.visibility;
  const pinned = kind === "news" && viewer.canModerate && input.pinned;
  const galleryIds = [...new Set(input.galleryMediaIds)];
  const linked = discussionsEnabled() ? (input.linked ?? null) : null;
  if (linked && !(await linkCard(viewer, linked)))
    throw new SocialError("thread_not_found");
  if (input.incomingPaths.length + galleryIds.length > MAX_IMAGES_PER_POST)
    throw new SocialError("too_many_images");
  if (!(await withinLimit(`post:${viewer.userId}`, 3600, 10)))
    throw new SocialError("post_rate_limited");

  // gallery images may only be reused by their owner
  if (galleryIds.length > 0) {
    const { data } = await db()
      .from("media")
      .select("id, visibility")
      .in("id", galleryIds)
      .eq("uploader_id", viewer.userId)
      .is("deleted_at", null);
    if ((data ?? []).length !== galleryIds.length)
      throw new SocialError("media_not_found");
    if (
      visibility === "public" &&
      data?.some((row) => row.visibility !== "public")
    )
      throw new SocialError("post_media_private");
  }

  // upload checks come first: nothing is published when a file is refused (SC-SOC-05)
  let uploaded: MediaRow[] = [];
  try {
    if (input.incomingPaths.length)
      uploaded = await ingestUploads(
        viewer.userId,
        input.incomingPaths,
        visibility,
      );
    const mediaIds = [...uploaded.map((m) => m.id), ...galleryIds];
    const coverId = mediaIds[(input.coverPosition ?? 1) - 1];
    const { data: post, error } = await db()
      .from("posts")
      .insert({
        author_id: viewer.userId,
        kind,
        body,
        visibility,
        pinned,
        ...(linked ? { linked_type: linked.type, linked_id: linked.id } : {}),
        ...(coverId && coverId !== mediaIds[0]
          ? { cover_media_id: coverId }
          : {}),
      })
      .select("id")
      .single();
    if (
      error?.code === "PGRST204" &&
      (linked || (coverId && coverId !== mediaIds[0]))
    )
      throw new SocialError("post_options_unavailable");
    if (error || !post) throw new Error(`post insert: ${error?.message}`);
    if (mediaIds.length > 0) {
      const { error: attErr } = await db()
        .from("media_attachments")
        .insert(
          mediaIds.map((id, i) => ({
            media_id: id,
            target_type: "post",
            target_id: post.id,
            position: i,
            caption: input.captions?.[i]?.slice(0, 200) ?? "",
          })),
        );
      if (attErr) {
        await db().from("posts").delete().eq("id", post.id);
        throw new Error(`attachments: ${attErr.message}`);
      }
    }
    if (visibility === "public")
      // the post is out already: a second attempt to publish would only repeat it
      await tellMentioned(viewer, post.id, body).catch((e) =>
        console.error(`mentions: ${(e as Error).message}`),
      );
    if (kind === "news")
      await writeAudit(viewer.userId, "news.published", {
        post_id: post.id,
        pinned,
      });
    if (kind === "news" && input.announce) {
      const told = await db().rpc("announce_news", {
        p_actor: viewer.userId,
        p_post: post.id,
      });
      // the news is out already: a second attempt to publish would only repeat it
      if (told.error) console.error(`announce news: ${told.error.message}`);
    }
    return post.id as string;
  } catch (e) {
    await discardUnpublishedMedia(uploaded);
    throw e;
  }
}

async function loadPost(id: string) {
  const { data, error } = await db()
    .from("posts")
    .select(
      "id, author_id, kind, visibility, moderation_status, deleted_at, pinned",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`post lookup: ${error.message}`);
  return data as {
    id: string;
    author_id: string;
    kind: string;
    visibility: string;
    moderation_status: string;
    deleted_at: string | null;
    pinned: boolean;
  } | null;
}

/** Soft delete by the author or a moderator; images lose their link at once, files go after 30 days. */
/** The author corrects the text; the pictures and the audience stay as they were published. */
export async function editPost(viewer: Viewer, postId: string, text: string) {
  if (!viewer.userId || !viewer.canPublish)
    throw new SocialError("post_forbidden");
  const body = text.trim();
  if (body.length < 1 || body.length > 2000)
    throw new SocialError("post_empty");
  if (!(await withinLimit(`post-edit:${viewer.userId}`, 3600, 30)))
    throw new SocialError("post_rate_limited");
  const { data, error } = await db()
    .from("posts")
    .update({ body, edited_at: new Date().toISOString() })
    .eq("id", postId)
    .eq("author_id", viewer.userId)
    .eq("moderation_status", "approved")
    .is("deleted_at", null)
    .select("kind");
  if (error) throw new Error(`post edit: ${error.message}`);
  if (!data.length) throw new SocialError("post_not_found");
  if (data[0].kind === "news")
    await writeAudit(viewer.userId, "news.edited", { post_id: postId });
}

export async function deletePost(
  viewer: Viewer,
  postId: string,
  reason?: string,
) {
  if (!viewer.userId) throw new SocialError("post_forbidden");
  const post = await loadPost(postId);
  if (!post || post.deleted_at) throw new SocialError("post_not_found");
  const own = post.author_id === viewer.userId;
  if (!own && !viewer.canModerate) throw new SocialError("post_not_found"); // no hint that it exists
  if (!own && (reason ?? "").trim().length < 3)
    throw new SocialError("reason_too_short");
  const { error } = await db()
    .from("posts")
    .update({ deleted_at: new Date().toISOString(), pinned: false })
    .eq("id", postId);
  if (error) throw new Error(`post deletion: ${error.message}`);
  await detachMedia("post", postId);
  await writeAudit(viewer.userId, "post.deleted", {
    post_id: postId,
    by: own ? "author" : "moderator",
    reason: reason ?? null,
  });
}

export async function setPinned(
  viewer: Viewer,
  postId: string,
  pinned: boolean,
) {
  if (!viewer.userId || !viewer.canModerate)
    throw new SocialError("news_forbidden");
  const post = await loadPost(postId);
  if (!post || post.deleted_at || post.kind !== "news")
    throw new SocialError("post_not_found");
  const { error } = await db()
    .from("posts")
    .update({ pinned })
    .eq("id", postId);
  if (error) throw new Error(`post pin: ${error.message}`);
  await writeAudit(viewer.userId, pinned ? "post.pinned" : "post.unpinned", {
    post_id: postId,
  });
}

/** Gives the like or takes it back. */
export async function toggleLike(viewer: Viewer, postId: string) {
  if (!viewer.userId || viewer.cls === "guest" || viewer.cls === "restricted")
    throw new SocialError("post_forbidden");
  const post = await loadPost(postId);
  if (
    !post ||
    post.deleted_at ||
    post.moderation_status !== "approved" ||
    !canSeePost(viewer, post)
  )
    throw new SocialError("post_not_found");
  if (discussionsEnabled()) {
    // the same, and the author hears about it
    const { error } = await db().rpc("community_react", {
      p_user: viewer.userId,
      p_post: postId,
      p_kind: "like",
    });
    if (error?.code === "P0001") throw new SocialError("post_not_found");
    if (error) throw new Error(`post reaction: ${error.message}`);
    return;
  }
  const { data: removed } = await db()
    .from("reactions")
    .delete()
    .eq("post_id", postId)
    .eq("user_id", viewer.userId)
    .eq("kind", "like")
    .select("post_id");
  if ((removed ?? []).length > 0) return;
  await db()
    .from("reactions")
    .upsert(
      { post_id: postId, user_id: viewer.userId, kind: "like" },
      { onConflict: "post_id,user_id,kind", ignoreDuplicates: true },
    );
}

export async function reportPost(
  viewer: Viewer,
  postId: string,
  reason: string,
) {
  if (!viewer.userId || viewer.cls === "guest")
    throw new SocialError("post_forbidden");
  const text = reason.trim();
  if (text.length < 3) throw new SocialError("reason_too_short");
  const post = await loadPost(postId);
  if (
    !post ||
    post.deleted_at ||
    post.moderation_status !== "approved" ||
    !canSeePost(viewer, post)
  )
    throw new SocialError("post_not_found");
  if (post.author_id === viewer.userId) throw new SocialError("report_own");
  const { error } = await db()
    .from("moderation_reports")
    .insert({
      reporter_id: viewer.userId,
      target_type: "post",
      target_id: postId,
      reason: text.slice(0, 500),
    });
  if (error?.code === "23505") throw new SocialError("report_duplicate");
  if (error) throw new Error(`report insert: ${error.message}`);
}

/* ---------------- moderation queue ---------------- */

export async function listOpenReports() {
  const { data, error } = await db()
    .from("moderation_reports")
    .select("id, reporter_id, target_type, target_id, reason, created_at")
    .eq("status", "open")
    .order("created_at");
  if (error) throw new Error(`reports: ${error.message}`);
  const reports = data ?? [];
  const postIds = [
    ...new Set(
      reports
        .filter((r) => r.target_type === "post")
        .map((r) => r.target_id as string),
    ),
  ];
  const mediaIds = [
    ...new Set(
      reports
        .filter((r) => r.target_type === "media")
        .map((r) => r.target_id as string),
    ),
  ];
  const markerIds = [
    ...new Set(
      reports
        .filter((r) => r.target_type === "marker")
        .map((r) => r.target_id as string),
    ),
  ];
  const { data: markers } = markerIds.length
    ? await db()
        .from("map_markers")
        .select(
          "id, author_id, name, description, moderation_status, deleted_at",
        )
        .in("id", markerIds)
    : { data: [] };
  const byMarker = new Map((markers ?? []).map((m) => [m.id as string, m]));
  const buildIds = reports
    .filter((r) => r.target_type === "build")
    .map((r) => r.target_id as string);
  const { data: builds } = buildIds.length
    ? await db()
        .from("builds")
        .select(
          "id, author_id, title, description, moderation_status, deleted_at",
        )
        .in("id", buildIds)
    : { data: [] };
  const byBuild = new Map((builds ?? []).map((b) => [b.id as string, b]));
  const commentIds = reports
    .filter((r) => r.target_type === "comment")
    .map((r) => r.target_id as string);
  const smsIds = reports
    .filter((r) => r.target_type === "sms")
    .map((r) => r.target_id as string);
  const [comments, messages] = await Promise.all([
    commentIds.length
      ? db()
          .from("community_comments")
          .select("id,author_id,body,hidden_at")
          .in("id", commentIds)
      : Promise.resolve({ data: [], error: null }),
    smsIds.length
      ? db().from("sms_messages").select("id,sender_id,body").in("id", smsIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (comments.error || messages.error)
    throw new Error("moderation attachments lookup failed");
  const byComment = new Map(comments.data.map((row) => [row.id, row]));
  const byMessage = new Map(messages.data.map((row) => [row.id, row]));
  const [{ data: posts }, { data: media }, { data: captions }] =
    await Promise.all([
      postIds.length
        ? db()
            .from("posts")
            .select(
              "id, author_id, body, kind, visibility, moderation_status, deleted_at, created_at",
            )
            .in("id", postIds)
        : Promise.resolve({ data: [] }),
      mediaIds.length
        ? db()
            .from("media")
            .select("id, uploader_id, moderation_status, deleted_at")
            .in("id", mediaIds)
        : Promise.resolve({ data: [] }),
      mediaIds.length
        ? db()
            .from("media_attachments")
            .select("media_id, caption")
            .eq("target_type", "gallery")
            .in("media_id", mediaIds)
        : Promise.resolve({ data: [] }),
    ]);
  const authors = await authorsOf([
    ...new Set([
      ...(posts ?? []).map((p) => p.author_id as string),
      ...(media ?? []).map((m) => m.uploader_id as string),
      ...(markers ?? []).map((m) => m.author_id as string),
      ...(builds ?? []).map((b) => b.author_id as string),
      ...comments.data.map((comment) => comment.author_id as string),
      ...messages.data.map((message) => message.sender_id as string),
    ]),
  ]);
  const byPost = new Map((posts ?? []).map((p) => [p.id as string, p]));
  const byMedia = new Map((media ?? []).map((m) => [m.id as string, m]));
  const captionOf = new Map(
    (captions ?? []).map((c) => [c.media_id as string, c.caption as string]),
  );
  return reports.map((r) => {
    const base = {
      id: r.id as string,
      reason: r.reason as string,
      createdAt: r.created_at as string,
    };
    if (r.target_type === "sms" || r.target_type === "comment") {
      const message =
        r.target_type === "sms" ? byMessage.get(r.target_id) : null;
      const comment =
        r.target_type === "comment" ? byComment.get(r.target_id) : null;
      const authorId = message?.sender_id ?? comment?.author_id;
      return {
        ...base,
        kind: r.target_type as "sms" | "comment",
        postId: r.target_id as string,
        mediaId: null,
        postBody: message?.body ?? comment?.body ?? "",
        postKind: r.target_type as string,
        postState: comment?.hidden_at
          ? "hidden"
          : message || comment
            ? "approved"
            : "gone",
        author: authorId ? (authors.get(authorId)?.name ?? "Игрок") : "—",
      };
    }
    if (r.target_type === "marker" || r.target_type === "build") {
      const b = byBuild.get(r.target_id as string);
      const m =
        byMarker.get(r.target_id as string) ?? (b && { ...b, name: b.title });
      return {
        ...base,
        kind: r.target_type as "marker" | "build",
        postId: r.target_id as string,
        mediaId: null as string | null,
        postBody: m
          ? [m.name as string, m.description as string]
              .filter(Boolean)
              .join(" — ")
          : "",
        postKind: r.target_type as string,
        postState: !m
          ? "gone"
          : m.deleted_at
            ? "deleted"
            : (m.moderation_status as string),
        author: m ? (authors.get(m.author_id as string)?.name ?? "Игрок") : "—",
      };
    }
    if (r.target_type === "media") {
      const m = byMedia.get(r.target_id as string);
      return {
        ...base,
        kind: "media" as const,
        postId: r.target_id as string,
        mediaId: r.target_id as string,
        postBody: captionOf.get(r.target_id as string) ?? "",
        postKind: "image",
        postState: !m
          ? "gone"
          : m.deleted_at
            ? "deleted"
            : (m.moderation_status as string),
        author: m
          ? (authors.get(m.uploader_id as string)?.name ?? "Игрок")
          : "—",
      };
    }
    const p = byPost.get(r.target_id as string);
    return {
      ...base,
      kind: "post" as const,
      postId: r.target_id as string,
      mediaId: null as string | null,
      postBody: (p?.body as string | undefined) ?? "",
      postKind: (p?.kind as string | undefined) ?? "post",
      postState: p?.deleted_at
        ? "deleted"
        : ((p?.moderation_status as string | undefined) ?? "gone"),
      author: p ? (authors.get(p.author_id as string)?.name ?? "Игрок") : "—",
    };
  });
}

/**
 * Decision on a report: hide, delete or keep (dismiss). Same target = all its open reports are closed.
 * The content is dealt with first and every step must succeed: a report is never closed as actioned
 * while its target is still visible. A failed decision leaves the report open and can be repeated.
 */
export async function decideReport(
  viewer: Viewer,
  reportId: string,
  decision: "hide" | "delete" | "dismiss",
  note: string,
) {
  if (!viewer.userId || !viewer.canModerate) throw new SocialError("forbidden");
  const reason = note.trim();
  if (decision !== "dismiss" && reason.length < 3)
    throw new SocialError("reason_too_short");
  const { data: rep, error: reportError } = await db()
    .from("moderation_reports")
    .select("id, target_type, target_id, status")
    .eq("id", reportId)
    .maybeSingle();
  if (reportError) throw new Error(`report lookup: ${reportError.message}`);
  if (!rep) throw new SocialError("report_not_found");
  if (rep.status !== "open") throw new SocialError("report_closed");
  const targetType = rep.target_type as
    "post" | "media" | "marker" | "sms" | "comment" | "build";
  const targetId = rep.target_id as string;

  if (targetType === "comment") {
    if (decision !== "dismiss") {
      const { error } = await db()
        .from("community_comments")
        .update({ hidden_at: new Date().toISOString(), pinned: false })
        .eq("id", targetId);
      if (error) throw new Error(`hide comment: ${error.message}`);
    }
  } else if (targetType === "build") {
    if (decision !== "dismiss")
      await removeBuild(viewer, targetId, decision, reason).catch((e) => {
        if (!(e instanceof SocialError && e.code === "build_not_found"))
          throw e;
      });
  } else if (targetType === "sms") {
    if (decision !== "dismiss") {
      const { error } = await db()
        .from("community_notifications")
        .update({ removed_at: new Date().toISOString() })
        .eq("target_type", "sms")
        .eq("target_id", targetId);
      if (error)
        throw new Error(`stop reported message delivery: ${error.message}`);
    }
  } else if (targetType === "marker") {
    if (decision !== "dismiss") {
      const { error } = await db()
        .from("map_markers")
        .update(
          decision === "hide"
            ? { moderation_status: "hidden", moderation_reason: reason }
            : {
                deleted_at: new Date().toISOString(),
                moderation_reason: reason,
              },
        )
        .eq("id", targetId);
      if (error) throw new Error(`moderate marker: ${error.message}`);
    }
  } else if (targetType === "media") {
    if (decision !== "dismiss")
      await moderateMedia(viewer, targetId, decision, reason).catch((e) => {
        if (!(e instanceof SocialError && e.code === "media_not_found"))
          throw e;
      });
  } else if (decision === "hide") {
    const { error } = await db()
      .from("posts")
      .update({
        moderation_status: "hidden",
        moderation_reason: reason,
        pinned: false,
      })
      .eq("id", targetId);
    if (error) throw new Error(`hide post: ${error.message}`);
  } else if (decision === "delete") {
    await deletePost(viewer, targetId, reason).catch((e) => {
      if (!(e instanceof SocialError && e.code === "post_not_found")) throw e;
    });
  }
  const { error: closeError } = await db()
    .from("moderation_reports")
    .update({
      status: decision === "dismiss" ? "dismissed" : "actioned",
      decided_by: viewer.userId,
      decided_at: new Date().toISOString(),
      decision_note: reason || null,
    })
    .eq("target_type", targetType)
    .eq("target_id", targetId)
    .eq("status", "open");
  if (closeError) throw new Error(`close report: ${closeError.message}`);
  await writeAudit(viewer.userId, `report.${decision}`, {
    report_id: reportId,
    target_type: targetType,
    target_id: targetId,
    note: reason || null,
  });
}
