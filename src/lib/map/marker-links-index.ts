import "server-only";
import { isEnabled } from "@/lib/flags";
import { db } from "@/lib/supabase-admin";

type Linked = {
  layer: Map<string, "builds" | "projects" | "events">;
  /** Percent of the route that already works, for the route of a project. */
  done: Map<string, number>;
};

/** Which markers have a build, a project or an event to come, out of those the viewer may see. */
export async function linkedMarkers(viewer: {
  userId: string | null;
  moderator: boolean;
}): Promise<Linked> {
  const layer: Linked["layer"] = new Map();
  const done: Linked["done"] = new Map();
  const none = Promise.resolve({ data: [], error: null });
  const p1a = isEnabled("ff_p1a");
  const [builds, projects, stages, events] = await Promise.all([
    isEnabled("ff_community_builds")
      ? db()
          .from("builds")
          .select("marker_id")
          .not("marker_id", "is", null)
          .eq("moderation_status", "approved")
          .is("deleted_at", null)
          .limit(1000)
      : none,
    p1a
      ? db()
          .from("projects")
          .select("route_marker_id, route_done")
          .not("route_marker_id", "is", null)
          .neq("status", "cancelled")
          .limit(1000)
      : none,
    p1a
      ? db()
          .from("project_stages")
          .select("marker_id, projects!inner(status)")
          .not("marker_id", "is", null)
          .neq("projects.status", "cancelled")
          .limit(1000)
      : none,
    isEnabled("ff_community_events") && isEnabled("ff_p1b_social")
      ? db()
          .rpc("read_events", {
            p_user: viewer.userId,
            p_staff: viewer.moderator,
          })
          .select("marker_id")
          .not("marker_id", "is", null)
          .is("cancelled_at", null)
          .gte("starts_at", new Date(Date.now() - 6 * 3_600_000).toISOString())
          .limit(1000)
      : none,
  ]);
  // the map stays usable without it
  for (const { error } of [builds, projects, stages, events])
    if (error) console.error("linked markers:", error.message);
  const ids = (rows: unknown) =>
    ((rows as { marker_id: string }[] | null) ?? []).map((r) => r.marker_id);
  for (const id of ids(builds.data)) layer.set(id, "builds");
  for (const id of ids(stages.data)) layer.set(id, "projects");
  for (const row of (projects.data ?? []) as {
    route_marker_id: string;
    route_done: number;
  }[]) {
    layer.set(row.route_marker_id, "projects");
    if (row.route_done) done.set(row.route_marker_id, row.route_done);
  }
  // what happens soon is worth more than what already stands there
  for (const id of ids(events.data)) layer.set(id, "events");
  return { layer, done };
}
