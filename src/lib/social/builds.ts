import "server-only";
import { likeTerm } from "@/lib/admin/players";
import { writeAudit } from "@/lib/audit";
import { isBookmarked } from "@/lib/community/discussions";
import { awardProgress } from "@/lib/community/progress";
import { isEnabled } from "@/lib/flags";
import { userIdByNick } from "@/lib/guilds/store";
import type { Dim } from "@/lib/map/dims";
import {
  canSee,
  type MarkerRow,
  type MarkerViewer,
} from "@/lib/map/marker-rules";
import { getMarkerViewer } from "@/lib/map/markers";
import { fullDate } from "@/lib/site/dates";
import { db } from "@/lib/supabase-admin";
import { isBuildCategory, type BuildCategory } from "./build-rules";
import { SocialError } from "./errors";
import { EVENT_ID } from "./events";
import {
  detachMedia,
  discardUnpublishedMedia,
  ingestUploads,
  type MediaRow,
} from "./media";
import { authorsOf } from "./authors";
import type { Viewer } from "./viewer";

export const BUILDS_PAGE = 24;
export const buildsEnabled = () => isEnabled("ff_community_builds");

export type BuildCard = {
  id: string;
  title: string;
  category: BuildCategory;
  image: string | null;
  authors: string[];
  likes: number;
  createdAt: string;
};

export type Place = {
  id: string;
  name: string;
  icon: string;
  dim: Dim;
  x: number;
  z: number;
};

export type Build = Omit<BuildCard, "authors"> & {
  authorId: string;
  description: string;
  images: { id: string; width: number; height: number }[];
  authors: { name: string; nick: string | null }[];
  hidden: boolean;
  hiddenReason: string | null;
  mine: boolean;
  liked: boolean;
  bookmarked: boolean;
  /** The viewer was invited as a co-author and has not answered yet. */
  invited: boolean;
  /** The viewer agreed to be a co-author. */
  coAuthor: boolean;
  /** Invitations without an answer; only the author sees them. */
  waiting: string[];
  project: { id: string; title: string } | null;
  /** Only when this viewer may see the marker itself. */
  place: Place | null;
  markerId: string | null;
};

type Row = {
  id: string;
  author_id: string;
  title: string;
  description: string;
  category: BuildCategory;
  marker_id: string | null;
  project_id: string | null;
  moderation_status: string;
  moderation_reason: string | null;
  created_at: string;
  build_authors: { user_id: string; accepted: boolean }[];
  build_likes: { count: number }[];
};
const COLUMNS =
  "id, author_id, title, description, category, marker_id, project_id, moderation_status, moderation_reason, created_at, build_authors(user_id, accepted), build_likes(count)";

const published = () =>
  db()
    .from("builds")
    .select(COLUMNS)
    .is("deleted_at", null)
    .eq("moderation_status", "approved");

async function imagesOf(ids: string[]) {
  const map = new Map<
    string,
    { id: string; width: number; height: number }[]
  >();
  if (!ids.length) return map;
  const { data, error } = await db()
    .from("media_attachments")
    .select("target_id, position, media!inner(id, width, height)")
    .eq("target_type", "build")
    .in("target_id", ids)
    .eq("media.moderation_status", "approved")
    .is("media.deleted_at", null)
    .order("position");
  if (error) throw new Error(`build pictures: ${error.message}`);
  for (const row of data as unknown as {
    target_id: string;
    media: { id: string; width: number; height: number };
  }[])
    map.set(row.target_id, [...(map.get(row.target_id) ?? []), row.media]);
  return map;
}

const teamOf = (row: Row) => [
  row.author_id,
  ...row.build_authors.filter((a) => a.accepted).map((a) => a.user_id),
];

async function toCards(rows: Row[]): Promise<BuildCard[]> {
  const [images, names] = await Promise.all([
    imagesOf(rows.map((r) => r.id)),
    authorsOf([...new Set(rows.flatMap(teamOf))]),
  ]);
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    category: row.category,
    image: images.get(row.id)?.[0]?.id ?? null,
    authors: teamOf(row).map((id) => names.get(id)?.name ?? "Игрок"),
    likes: row.build_likes[0]?.count ?? 0,
    createdAt: row.created_at,
  }));
}

/** Ids of the builds a player made, their own and those they agreed to be a co-author of. */
async function idsAsCoAuthor(userId: string) {
  const { data, error } = await db()
    .from("build_authors")
    .select("build_id")
    .eq("user_id", userId)
    .eq("accepted", true)
    .limit(200);
  if (error) throw new Error(`co-author builds: ${error.message}`);
  return data.map((row) => row.build_id as string);
}

export async function listBuilds(
  f: { q?: string; category?: string; author?: string; page?: number } = {},
  limit = BUILDS_PAGE,
) {
  let q = published();
  if (f.category && isBuildCategory(f.category))
    q = q.eq("category", f.category);
  const term = likeTerm(f.q ?? "");
  if (term) q = q.ilike("title", `%${term}%`);
  if (f.author) {
    const userId = await userIdByNick(f.author.trim());
    if (!userId) return { builds: [] as BuildCard[], hasMore: false };
    const ids = await idsAsCoAuthor(userId);
    q = ids.length
      ? q.or(`author_id.eq.${userId},id.in.(${ids.join(",")})`)
      : q.eq("author_id", userId);
  }
  const from = Math.max(0, f.page ?? 0) * limit;
  const { data, error } = await q
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + limit);
  if (error) throw new Error(`builds: ${error.message}`);
  const rows = data as unknown as Row[];
  return {
    builds: await toCards(rows.slice(0, limit)),
    hasMore: rows.length > limit,
  };
}

/** Published builds that name this marker as their place. The caller has checked the marker. */
export async function buildsAtMarker(markerId: string) {
  const { data, error } = await published()
    .eq("marker_id", markerId)
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) throw new Error(`builds at marker: ${error.message}`);
  return toCards(data as unknown as Row[]);
}

async function markerRow(id: string | null) {
  if (!id) return null;
  const { data, error } = await db()
    .from("map_markers")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`place: ${error.message}`);
  return data as MarkerRow | null;
}

/** The place of an object that is tied to a marker, for those who may see the marker. */
export async function placeOf(
  markerId: string | null,
  v?: MarkerViewer,
): Promise<Place | null> {
  if (!markerId || !isEnabled("ff_p1c_atlas")) return null;
  const row = await markerRow(markerId);
  if (!row || !canSee(v ?? (await getMarkerViewer()), row)) return null;
  const { name, icon, dim, x, z } = row;
  return { id: row.id, name, icon, dim, x, z };
}

export async function getBuild(
  viewer: Viewer,
  id: string,
): Promise<Build | null> {
  if (!EVENT_ID.test(id)) return null;
  const { data, error } = await db()
    .from("builds")
    .select(COLUMNS)
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(`build: ${error.message}`);
  if (!data) return null;
  const row = data as unknown as Row;
  const mine = row.author_id === viewer.userId;
  const hidden = row.moderation_status !== "approved";
  if (hidden && !mine && !viewer.canModerate) return null;
  const own = row.build_authors.find((a) => a.user_id === viewer.userId);
  const [images, names, place, project, like, bookmarked] = await Promise.all([
    imagesOf([id]),
    authorsOf([row.author_id, ...row.build_authors.map((a) => a.user_id)]),
    placeOf(row.marker_id),
    row.project_id
      ? db()
          .from("projects")
          .select("id, title")
          .eq("id", row.project_id)
          .neq("status", "cancelled")
          .maybeSingle()
      : { data: null, error: null },
    viewer.userId
      ? db()
          .from("build_likes")
          .select("build_id")
          .eq("build_id", id)
          .eq("user_id", viewer.userId)
          .maybeSingle()
      : { data: null, error: null },
    viewer.userId && isEnabled("ff_social_comments")
      ? isBookmarked(viewer.userId, "build", id)
      : false,
  ]);
  const failed = project.error ?? like.error;
  if (failed) throw new Error(`build details: ${failed.message}`);
  const pictures = images.get(id) ?? [];
  return {
    id,
    authorId: row.author_id,
    title: row.title,
    description: row.description,
    category: row.category,
    image: pictures[0]?.id ?? null,
    images: pictures,
    authors: teamOf(row).map((user) => ({
      name: names.get(user)?.name ?? "Игрок",
      nick: names.get(user)?.nick ?? null,
    })),
    likes: row.build_likes[0]?.count ?? 0,
    createdAt: row.created_at,
    hidden,
    hiddenReason: row.moderation_reason,
    mine,
    liked: !!like.data,
    bookmarked,
    invited: !!own && !own.accepted,
    coAuthor: !!own?.accepted,
    waiting: mine
      ? row.build_authors
          .filter((a) => !a.accepted)
          .map((a) => names.get(a.user_id)?.name ?? "Игрок")
      : [],
    project: project.data as { id: string; title: string } | null,
    place,
    markerId: row.marker_id,
  };
}

/** What a player may tie a build or a project to: their markers. */
export async function myMarkers(userId: string, kinds = ["point", "path"]) {
  if (!isEnabled("ff_p1c_atlas")) return [];
  const { data, error } = await db()
    .from("map_markers")
    .select("id, name, kind")
    .eq("author_id", userId)
    .in("kind", kinds)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`own markers: ${error.message}`);
  return data as { id: string; name: string; kind: string }[];
}

/* ---------------- changes ---------------- */
const uuidOrNull = (v: string) => (EVENT_ID.test(v) ? v : null);

/** Database functions raise the code of the message to show; anything else is a real fault. */
async function call(name: string, args: Record<string, unknown>) {
  const { data, error } = await db().rpc(name, args);
  if (error?.code === "P0001") throw new SocialError(error.message);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
}

export async function saveBuild(
  viewer: Viewer,
  id: string | null,
  input: {
    title: string;
    description: string;
    category: string;
    markerId: string;
    projectId: string;
    uploads: string[];
  },
): Promise<string> {
  if (!viewer.userId || !viewer.canPublish)
    throw new SocialError("build_forbidden");
  if (
    input.title.length < 3 ||
    input.title.length > 120 ||
    input.description.length > 2000 ||
    !isBuildCategory(input.category)
  )
    throw new SocialError("build_invalid");
  let uploaded: MediaRow[] = [];
  try {
    if (input.uploads.length)
      uploaded = await ingestUploads(viewer.userId, input.uploads, "public");
    const saved = (await call("build_save", {
      p_actor: viewer.userId,
      p_build: id,
      p_title: input.title,
      p_description: input.description,
      p_category: input.category,
      p_marker: uuidOrNull(input.markerId),
      p_project: uuidOrNull(input.projectId),
      p_media: uploaded.map((m) => m.id),
    })) as string;
    if (!id) await awardProgress(viewer.userId, "build");
    return saved;
  } catch (e) {
    await discardUnpublishedMedia(uploaded);
    throw e;
  }
}

async function ownBuild(viewer: Viewer, id: string) {
  const build = await getBuild(viewer, id);
  if (!build?.mine) throw new SocialError("build_not_found");
  return build;
}

export async function removeBuildImage(
  viewer: Viewer,
  id: string,
  mediaId: string,
) {
  await ownBuild(viewer, id);
  await detachMedia("build", id, mediaId);
}

export async function inviteBuildAuthor(
  viewer: Viewer,
  id: string,
  nick: string,
) {
  const user = await userIdByNick(nick);
  if (!user) throw new SocialError("build_author_invalid");
  await call("build_invite", {
    p_actor: viewer.userId,
    p_build: id,
    p_user: user,
  });
}

/** The invited player agrees, refuses, or later leaves the list of authors. */
export async function answerBuildInvite(
  viewer: Viewer,
  id: string,
  accept: boolean,
) {
  const rows = accept
    ? db().from("build_authors").update({ accepted: true })
    : db().from("build_authors").delete();
  const { data, error } = await rows
    .eq("build_id", id)
    .eq("user_id", viewer.userId!)
    .select("build_id");
  if (error) throw new Error(`co-author answer: ${error.message}`);
  if (!data.length) throw new SocialError("build_not_found");
}

export async function likeBuild(viewer: Viewer, id: string) {
  if (viewer.cls === "guest" || viewer.cls === "restricted")
    throw new SocialError("build_forbidden");
  await call("build_like", { p_user: viewer.userId, p_build: id });
}

export async function reportBuild(viewer: Viewer, id: string, reason: string) {
  const build = await getBuild(viewer, id);
  if (!build || build.hidden) throw new SocialError("build_not_found");
  if (build.mine) throw new SocialError("report_own");
  if (reason.length < 3) throw new SocialError("reason_too_short");
  const { error } = await db()
    .from("moderation_reports")
    .insert({
      reporter_id: viewer.userId,
      target_type: "build",
      target_id: id,
      reason: reason.slice(0, 500),
    });
  if (error?.code === "23505") throw new SocialError("report_duplicate");
  if (error) throw new Error(`build report: ${error.message}`);
}

/** The author takes the build away, or a moderator hides or deletes it with a reason. */
export async function removeBuild(
  viewer: Viewer,
  id: string,
  mode: "hide" | "delete",
  reason = "",
) {
  const build = await getBuild(viewer, id);
  if (!build || !(build.mine || viewer.canModerate))
    throw new SocialError("build_not_found");
  const own = build.mine && mode === "delete";
  if (!own && !viewer.canModerate) throw new SocialError("build_not_found");
  if (!own && reason.length < 3) throw new SocialError("reason_too_short");
  const { error } = await db()
    .from("builds")
    .update(
      mode === "hide"
        ? { moderation_status: "hidden", moderation_reason: reason }
        : { deleted_at: new Date().toISOString() },
    )
    .eq("id", id);
  if (error) throw new Error(`build removal: ${error.message}`);
  if (mode === "delete") await detachMedia("build", id);
  await writeAudit(
    viewer.userId!,
    `build.${mode === "hide" ? "hidden" : "deleted"}`,
    {
      build_id: id,
      by: own ? "author" : "moderator",
      reason: reason || null,
    },
  );
}

/** A card for the grids of the site: the builds list and a profile. */
export const buildTile = (b: BuildCard, without?: string) => {
  const others = b.authors.filter((name) => name !== without);
  return {
    id: b.id,
    href: `/social/builds/${b.id}`,
    image: b.image && `/api/media/${b.image}?size=thumb`,
    title: b.title,
    note: !without
      ? others.join(", ")
      : others.length
        ? `с ${others.join(", ")}`
        : fullDate(b.createdAt),
  };
};
