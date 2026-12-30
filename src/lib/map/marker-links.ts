import "server-only";
import { discussionsEnabled, getThread } from "@/lib/community/discussions";
import { isEnabled } from "@/lib/flags";
import { STATUS_LABEL } from "@/lib/projects/store";
import { projectsAtMarker, type StageStatus } from "@/lib/projects/work";
import { buildsAtMarker, buildsEnabled } from "@/lib/social/builds";
import { shotsAt } from "@/lib/social/gallery";
import { postsAbout } from "@/lib/social/store";
import { getViewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";
import type { MarkerViewer } from "./marker-rules";
import { getVisibleMarkerRow, MarkerError } from "./markers";

/** What the site knows about the place of a marker; the Atlas card shows it under the description. */
export type MarkerLinks = {
  builds: {
    id: string;
    title: string;
    authors: string[];
    image: string | null;
  }[];
  projects: {
    id: string;
    title: string;
    status: string;
    stages: { title: string; note: string; status: StageStatus }[];
    needs: { title: string; amount: string }[];
  }[];
  events: { id: string; title: string; startsAt: string }[];
  /** The latest notes of guests; null when this place has no guest book for this viewer. */
  guests: { author: string; body: string }[] | null;
  /** Posts of the feed about this place. */
  posts: { id: string; author: string; body: string }[];
  /** Pictures of the gallery taken here. */
  shots: { id: string; caption: string; author: string }[];
  /** The viewer may write a post about it. */
  canTell: boolean;
  /** The marker is the viewer's own, so they may tell about what they built here. */
  canAddBuild: boolean;
};

/** Events to come at this marker, out of those the viewer may see. */
export async function eventsAt(markerId: string) {
  if (!isEnabled("ff_community_events") || !isEnabled("ff_p1b_social"))
    return [];
  const viewer = await getViewer();
  const { data, error } = await db()
    .rpc("read_events", { p_user: viewer.userId, p_staff: viewer.canModerate })
    .select("id, title, starts_at")
    .eq("marker_id", markerId)
    .is("cancelled_at", null)
    .gte("starts_at", new Date(Date.now() - 6 * 3_600_000).toISOString())
    .order("starts_at")
    .limit(3);
  if (error) throw new Error(`marker events: ${error.message}`);
  return (data as { id: string; title: string; starts_at: string }[]).map(
    (e) => ({ id: e.id, title: e.title, startsAt: e.starts_at }),
  );
}

async function guestsAt(id: string) {
  if (!discussionsEnabled()) return null;
  const thread = await getThread(await getViewer(), "marker", id);
  return (
    thread?.comments.slice(0, 3).map((c) => ({
      author: c.nick ?? c.author,
      body: cut(c.body, 120),
    })) ?? null
  );
}

const cut = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length)}…` : text;

export async function markerLinks(
  v: MarkerViewer,
  id: string,
): Promise<MarkerLinks> {
  const marker = await getVisibleMarkerRow(v, id);
  if (!marker) throw new MarkerError("marker_not_found");
  const viewer = await getViewer();
  const [builds, projects, events, guests, posts, shots] = await Promise.all([
    buildsEnabled() ? buildsAtMarker(id) : [],
    isEnabled("ff_p1a") ? projectsAtMarker(id) : [],
    eventsAt(id),
    guestsAt(id),
    isEnabled("ff_p1a") ? postsAbout(viewer, { type: "marker", id }) : [],
    isEnabled("ff_p1a") ? shotsAt(id) : [],
  ]);
  return {
    builds: builds.map(({ id, title, authors, image }) => ({
      id,
      title,
      authors,
      image,
    })),
    projects: projects.map((p) => ({ ...p, status: STATUS_LABEL[p.status] })),
    events,
    guests,
    posts: posts.map((p) => ({
      id: p.id,
      author: p.author.name,
      body: cut(p.body, 90),
    })),
    shots: shots.map((s) => ({
      id: s.id,
      caption: s.caption,
      author: s.owner,
    })),
    canTell: isEnabled("ff_p1a") && discussionsEnabled() && viewer.canPublish,
    canAddBuild: buildsEnabled() && v.member && v.userId === marker.author_id,
  };
}
