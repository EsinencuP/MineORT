import "server-only";
import { isEnabled } from "@/lib/flags";
import type { MarkerRow } from "@/lib/map/marker-rules";
import { canSee } from "@/lib/map/marker-rules";
import { getMarkerViewer } from "@/lib/map/markers";
import type { TrailPoint } from "@/lib/map/trail-geometry";
import { authorsOf } from "@/lib/social/authors";
import { toPlace, type Place } from "@/lib/social/builds";
import { call } from "@/lib/social/call";
import { SocialError } from "@/lib/social/errors";
import { calendarEnabled } from "@/lib/social/events";
import type { Viewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";
import type { Need, ProjectDetail } from "./store";

export const STAGE_STATUS = {
  todo: "Впереди",
  now: "Сейчас",
  done: "Готово",
} as const;
export type StageStatus = keyof typeof STAGE_STATUS;
export const MAX_STAGES = 20;

export type Stage = {
  id: string;
  title: string;
  note: string;
  status: StageStatus;
  /** Only when this viewer may see the marker. */
  place: Place | null;
  markerId: string | null;
};

export type Contribution = {
  id: string;
  needId: string;
  need: string;
  unit: string;
  name: string;
  quantity: number | null;
  note: string;
  mine: boolean;
};

export type ProjectWork = {
  stages: Stage[];
  updates: { id: string; body: string; createdAt: string }[];
  /** Not decided yet: all of them for the organiser, their own for a participant. */
  waiting: Contribution[];
  /** What each participant has brought, by user id, as a line of text. */
  brought: Record<string, string>;
  route: { place: Place; geometry: TrailPoint[][]; done: number } | null;
  routeMarkerId: string | null;
  meeting: { id: string; title: string; startsAt: string } | null;
  /** The calendar is on, so a meeting can be appointed. */
  canMeet: boolean;
};

export const amountText = (quantity: number | null, unit: string) =>
  quantity === null
    ? ""
    : `${quantity.toLocaleString("ru-RU")}${unit ? ` ${unit}` : ""}`;

type ContributionRow = {
  id: string;
  need_id: string;
  user_id: string;
  quantity: number | null;
  note: string;
  accepted: boolean | null;
};

/** "Рельсы 640 шт., Фонари" for every participant with confirmed shares. */
export function broughtBy(
  rows: Pick<ContributionRow, "need_id" | "user_id" | "quantity">[],
  needs: Pick<Need, "id" | "title" | "unit">[],
) {
  const totals = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const mine = totals.get(row.user_id) ?? new Map<string, number>();
    mine.set(row.need_id, (mine.get(row.need_id) ?? 0) + (row.quantity ?? 0));
    totals.set(row.user_id, mine);
  }
  return Object.fromEntries(
    [...totals].map(([user, mine]) => [
      user,
      needs
        .filter((n) => mine.has(n.id))
        .map((n) =>
          `${n.title} ${amountText(mine.get(n.id) || null, n.unit)}`.trim(),
        )
        .join(", "),
    ]),
  );
}

/** The nearest event of the project that this viewer may see. */
async function nextMeeting(viewer: Viewer, projectId: string) {
  if (!calendarEnabled()) return null;
  const { data, error } = await db()
    .rpc("read_events", {
      p_user: viewer.userId,
      p_staff: viewer.canModerate,
      p_from: new Date().toISOString(),
    })
    .select("id, title, starts_at")
    .eq("project_id", projectId)
    .is("cancelled_at", null)
    .order("starts_at")
    .limit(1);
  if (error) throw new Error(`project meeting: ${error.message}`);
  const e = (data as { id: string; title: string; starts_at: string }[])[0];
  return e ? { id: e.id, title: e.title, startsAt: e.starts_at } : null;
}

export async function getProjectWork(
  viewer: Viewer,
  p: ProjectDetail,
): Promise<ProjectWork> {
  let shares = db()
    .from("project_contributions")
    .select("id, need_id, user_id, quantity, note, accepted")
    .eq("project_id", p.id);
  // guests do not see who takes part, so they do not see who brought what either
  if (!viewer.userId) shares = shares.eq("accepted", false).limit(0);
  const [stages, updates, contributions, meeting] = await Promise.all([
    db()
      .from("project_stages")
      .select("id, title, note, status, marker_id")
      .eq("project_id", p.id)
      .order("position")
      .order("created_at"),
    db()
      .from("project_updates")
      .select("id, body, created_at")
      .eq("project_id", p.id)
      .order("created_at", { ascending: false })
      .limit(50),
    shares.order("created_at").limit(1000),
    nextMeeting(viewer, p.id),
  ]);
  if (stages.error || updates.error || contributions.error)
    throw new Error(
      `project work: ${(stages.error ?? updates.error ?? contributions.error)!.message}`,
    );

  const markerIds = [
    ...new Set(
      [p.routeMarkerId, ...stages.data.map((s) => s.marker_id)].filter(
        (id): id is string => !!id,
      ),
    ),
  ];
  const markers = new Map<string, MarkerRow>();
  if (markerIds.length && isEnabled("ff_p1c_atlas")) {
    const [who, { data, error }] = await Promise.all([
      getMarkerViewer(),
      db().from("map_markers").select("*").in("id", markerIds),
    ]);
    if (error) throw new Error(`project places: ${error.message}`);
    for (const row of data as MarkerRow[])
      if (canSee(who, row)) markers.set(row.id, row);
  }
  const rows = contributions.data as ContributionRow[];
  const waiting = rows.filter(
    (r) => r.accepted === null && (p.isAuthor || r.user_id === viewer.userId),
  );
  const names = await authorsOf([...new Set(waiting.map((r) => r.user_id))]);
  const needOf = new Map(p.needs.map((n) => [n.id, n]));
  const route = p.routeMarkerId ? markers.get(p.routeMarkerId) : undefined;
  return {
    stages: stages.data.map((s) => {
      const row = s.marker_id ? markers.get(s.marker_id) : undefined;
      return {
        id: s.id,
        title: s.title,
        note: s.note,
        status: s.status as StageStatus,
        place: row ? toPlace(row) : null,
        markerId: s.marker_id,
      };
    }),
    updates: updates.data.map((u) => ({
      id: u.id,
      body: u.body,
      createdAt: u.created_at,
    })),
    waiting: waiting.map((r) => ({
      id: r.id,
      needId: r.need_id,
      need: needOf.get(r.need_id)?.title ?? "",
      unit: needOf.get(r.need_id)?.unit ?? "",
      name: names.get(r.user_id)?.name ?? "Игрок",
      quantity: r.quantity,
      note: r.note,
      mine: r.user_id === viewer.userId,
    })),
    brought: broughtBy(
      rows.filter((r) => r.accepted),
      p.needs,
    ),
    route: route?.geometry
      ? { place: toPlace(route), geometry: route.geometry, done: p.routeDone }
      : null,
    routeMarkerId: p.routeMarkerId,
    meeting,
    canMeet: calendarEnabled(),
  };
}

/** Projects that name this marker as their route or as the place of a stage. The caller has checked the marker. */
export async function projectsAtMarker(markerId: string) {
  const stageOf = await db()
    .from("project_stages")
    .select("project_id")
    .eq("marker_id", markerId)
    .limit(20);
  if (stageOf.error)
    throw new Error(`stages at marker: ${stageOf.error.message}`);
  const ids = [...new Set(stageOf.data.map((s) => s.project_id as string))];
  const { data, error } = await db()
    .from("projects")
    .select(
      "id, title, status, project_stages(title, note, status, position), project_needs(title, unit, quantity_needed, quantity_done, done, position)",
    )
    .neq("status", "cancelled")
    .or(
      `route_marker_id.eq.${markerId}${ids.length ? `,id.in.(${ids.join(",")})` : ""}`,
    )
    .order("created_at", { ascending: false })
    .limit(3);
  if (error) throw new Error(`projects at marker: ${error.message}`);
  const inOrder = <T extends { position: number }>(rows: T[]) =>
    rows.sort((a, b) => a.position - b.position);
  return data.map((p) => ({
    id: p.id as string,
    title: p.title as string,
    status: p.status as ProjectDetail["status"],
    stages: inOrder(p.project_stages).map((s) => ({
      title: s.title as string,
      note: s.note as string,
      status: s.status as StageStatus,
    })),
    needs: inOrder(p.project_needs)
      .filter((n) => !n.done)
      .map((n) => ({
        title: n.title as string,
        amount: n.quantity_needed
          ? `${amountText(n.quantity_done, "")} из ${amountText(n.quantity_needed, n.unit)}`
          : "",
      })),
  }));
}

/* ---------------- changes ---------------- */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidOrNull = (v: string) => (UUID.test(v) ? v : null);

function member(viewer: Viewer) {
  if (!viewer.userId || !viewer.canPublish)
    throw new SocialError("project_forbidden");
  return viewer.userId;
}

async function ownStage(viewer: Viewer, projectId: string, stageId: string) {
  await call("project_owned", {
    p_actor: member(viewer),
    p_project: projectId,
  });
  const { data, error } = await db()
    .from("project_stages")
    .select("id, position")
    .eq("project_id", projectId)
    .order("position")
    .order("created_at");
  if (error) throw new Error(`project stages: ${error.message}`);
  const at = data.findIndex((s) => s.id === stageId);
  if (at < 0) throw new SocialError("project_stage_not_found");
  return { stage: data[at], before: data[at - 1] };
}

export async function saveStage(
  viewer: Viewer,
  projectId: string,
  stageId: string,
  input: { title: string; note: string; status: string; markerId: string },
) {
  if (
    !input.title ||
    input.title.length > 80 ||
    input.note.length > 200 ||
    !Object.hasOwn(STAGE_STATUS, input.status)
  )
    throw new SocialError("project_stage_invalid");
  await call("project_stage_save", {
    p_actor: member(viewer),
    p_project: projectId,
    p_stage: uuidOrNull(stageId),
    p_title: input.title,
    p_note: input.note,
    p_status: input.status,
    p_marker: uuidOrNull(input.markerId),
  });
}

export async function removeStage(
  viewer: Viewer,
  projectId: string,
  id: string,
) {
  const { stage } = await ownStage(viewer, projectId, id);
  const { error } = await db()
    .from("project_stages")
    .delete()
    .eq("id", stage.id);
  if (error) throw new Error(`stage delete: ${error.message}`);
}

/** Puts the stage one place earlier. */
export async function raiseStage(
  viewer: Viewer,
  projectId: string,
  id: string,
) {
  const { stage, before } = await ownStage(viewer, projectId, id);
  if (!before) return;
  const place = (id: string, position: number) =>
    db().from("project_stages").update({ position }).eq("id", id);
  const results = [
    await place(stage.id, before.position),
    await place(before.id, stage.position),
  ];
  const failed = results.find((r) => r.error)?.error;
  if (failed) throw new Error(`stage order: ${failed.message}`);
}

export async function setRoute(
  viewer: Viewer,
  projectId: string,
  markerId: string,
  done: number,
) {
  if (!Number.isInteger(done) || done < 0 || done > 100)
    throw new SocialError("project_invalid");
  await call("project_route_set", {
    p_actor: member(viewer),
    p_project: projectId,
    p_marker: uuidOrNull(markerId),
    p_done: done,
  });
}

export async function addUpdate(
  viewer: Viewer,
  projectId: string,
  body: string,
) {
  if (body.length < 3 || body.length > 1000)
    throw new SocialError("project_news_invalid");
  await call("project_update_add", {
    p_actor: member(viewer),
    p_project: projectId,
    p_body: body,
  });
}

export async function removeUpdate(
  viewer: Viewer,
  projectId: string,
  id: string,
) {
  await call("project_owned", {
    p_actor: member(viewer),
    p_project: projectId,
  });
  const { error } = await db()
    .from("project_updates")
    .delete()
    .eq("project_id", projectId)
    .eq("id", id);
  if (error) throw new Error(`project news delete: ${error.message}`);
}

const validAmount = (n: number | null) =>
  n === null || (Number.isInteger(n) && n >= 1 && n <= 100_000);

export async function contribute(
  viewer: Viewer,
  projectId: string,
  input: { needId: string; quantity: number | null; note: string },
) {
  if (!validAmount(input.quantity) || !UUID.test(input.needId))
    throw new SocialError("project_contribution_invalid");
  const { data: need, error } = await db()
    .from("project_needs")
    .select("quantity_needed")
    .eq("id", input.needId)
    .maybeSingle();
  if (error) throw new Error(`project need: ${error.message}`);
  await call("project_contribute", {
    p_user: member(viewer),
    p_project: projectId,
    p_need: input.needId,
    // work without an amount is simply done or not
    p_quantity: need?.quantity_needed ? input.quantity : null,
    p_note: input.note.slice(0, 200),
  });
}

export async function decideContribution(
  viewer: Viewer,
  id: string,
  accept: boolean,
  quantity: number | null,
) {
  if (!validAmount(quantity) || !UUID.test(id))
    throw new SocialError("project_contribution_invalid");
  await call("project_contribution_decide", {
    p_actor: member(viewer),
    p_contribution: id,
    p_accept: accept,
    p_quantity: quantity,
  });
}
