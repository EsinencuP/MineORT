import "server-only";
import { writeAudit } from "@/lib/audit";
import { getMarker, getMarkerViewer } from "@/lib/map/markers";
import { isEnabled } from "@/lib/flags";
import { db } from "@/lib/supabase-admin";
import { authorsOf } from "./authors";
import { call } from "./call";
import { SocialError } from "./errors";
import {
  EVENT_AUDIENCE,
  EVENT_CATEGORIES,
  MAX_EVENT_IMAGES,
  MAX_WINNERS,
  type EventCategory,
  type EventVisibility,
} from "./event-rules";
import {
  detachMedia,
  discardUnpublishedMedia,
  ingestUploads,
  type MediaRow,
} from "./media";
import type { Viewer } from "./viewer";

const RPC_ERRORS = new Set([
  "event_not_found",
  "event_cancelled",
  "event_past",
  "event_already_joined",
  "event_full",
  "event_offer_expired",
  "event_invite_unavailable",
  "event_request_gone",
  "post_rate_limited",
  "forbidden",
]);

export type EventView = {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  place: string;
  category: EventCategory;
  seatsLimit: number | null;
  attendees: number;
  joined: boolean;
  organizerId: string;
  organizerName: string;
  organizerNick: string | null;
  organizerTz: string;
  cancelled: boolean;
  cancelReason: string | null;
  rescheduledFrom: string | null;
  past: boolean;
  started: boolean;
  /** Organizer or staff: may reschedule and cancel. */
  canManage: boolean;
  visibility: EventVisibility;
  markerId: string | null;
  projectId: string | null;
  sequence: number;
  updatedAt: string;
  reserved: number;
  waiting: boolean;
  offeredUntil: string | null;
  rules: string;
  coverMediaId: string | null;
  results: string;
  hasResults: boolean;
  /** The organiser lets people in one by one. */
  approval: boolean;
  /** Everybody who sees the event also sees who comes. */
  publicList: boolean;
  /** The viewer has asked to be let in. */
  requested: boolean;
  /** Open requests, for the organiser; 0 for others. */
  requests: number;
};

export const EVENT_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const eventPath = (id: string) => `/social/calendar/${id}`;

export function seatHoldSeconds() {
  const configured = Number(process.env.EVENT_SEAT_HOLD_SECONDS);
  return Number.isInteger(configured) && configured >= 60 && configured <= 86400
    ? configured
    : 900;
}

export type EventInput = {
  title: string;
  description: string;
  rules: string;
  startsAt: string;
  tz: string;
  durationMinutes: number;
  place: string;
  category: string;
  seatsLimit: number | null;
  visibility: string;
  markerId: string;
  projectId: string;
  /** A new cover, or none; `dropCover` takes the present one away. */
  upload?: string;
  dropCover?: boolean;
  approval?: boolean;
  publicList?: boolean;
};

async function within(key: string, windowSeconds: number, limit: number) {
  const { data, error } = await db().rpc("hit_rate_limit", {
    p_key: key,
    p_window_seconds: windowSeconds,
    p_limit: limit,
  });
  if (error) throw new Error(`hit_rate_limit: ${error.message}`);
  return data === true;
}

/** Only real IANA zone names are stored. */
function validZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/** The active guild of the player; null when there is none. */
export async function guildOf(userId: string) {
  const { data, error } = await db()
    .from("guild_members")
    .select("guild_id, guilds!inner(status)")
    .eq("user_id", userId)
    .eq("status", "active")
    .eq("guilds.status", "active")
    .maybeSingle();
  if (error) throw new Error(`event guild lookup: ${error.message}`);
  return (data?.guild_id as string | undefined) ?? null;
}

/** Creates an event (id is null) or changes the viewer's own one. Its time is changed by rescheduling. */
export async function saveEvent(
  viewer: Viewer,
  id: string | null,
  input: EventInput,
) {
  if (!viewer.userId || !viewer.canPublish)
    throw new SocialError("event_forbidden");
  const old = id ? await getEvent(viewer, id, false) : null;
  if (id && old?.organizerId !== viewer.userId)
    throw new SocialError("event_not_found");
  const { durationMinutes: duration, seatsLimit: seats } = input;
  if (
    input.title.length < 3 ||
    input.title.length > 120 ||
    input.description.length > 2000 ||
    input.rules.length > 1000 ||
    input.place.length > 120 ||
    !Number.isInteger(duration) ||
    duration < 15 ||
    duration > 1440 ||
    (seats !== null && (!Number.isInteger(seats) || seats < 1 || seats > 500))
  )
    throw new SocialError("event_invalid");
  const start = Date.parse(old?.startsAt ?? input.startsAt);
  if (!Number.isFinite(start)) throw new SocialError("event_invalid");
  if (!old && start <= Date.now()) throw new SocialError("event_past_date");

  const advanced = calendarEnabled();
  const visibility = (advanced && input.visibility) || "signed_in";
  if (!Object.hasOwn(EVENT_AUDIENCE, visibility))
    throw new SocialError("event_invalid");
  const guild = visibility === "guild" ? await guildOf(viewer.userId) : null;
  if (visibility === "guild" && !guild) throw new SocialError("event_no_guild");
  const markerId = (advanced && input.markerId) || null;
  if (
    markerId &&
    markerId !== old?.markerId &&
    (!EVENT_ID.test(markerId) ||
      !isEnabled("ff_p1c_atlas") ||
      !(await getMarker(await getMarkerViewer(), markerId)))
  )
    throw new SocialError("event_marker_invalid");
  const projectId = (advanced && input.projectId) || null;
  if (projectId && !EVENT_ID.test(projectId))
    throw new SocialError("event_project_forbidden");
  if (!id && !(await within(`event:${viewer.userId}`, 3600, 10)))
    throw new SocialError("post_rate_limited");

  let uploaded: MediaRow[] = [];
  try {
    if (input.upload)
      uploaded = await ingestUploads(viewer.userId, [input.upload], "public");
    const cover =
      uploaded[0]?.id ?? (input.dropCover ? null : (old?.coverMediaId ?? null));
    const saved = (await call("event_save", {
      p_user: viewer.userId,
      p_event: id,
      p_title: input.title,
      p_description: input.description,
      p_rules: input.rules,
      p_starts_at: new Date(start).toISOString(),
      p_duration: duration,
      p_tz: validZone(input.tz),
      p_place: input.place,
      p_category: Object.hasOwn(EVENT_CATEGORIES, input.category)
        ? input.category
        : "other",
      p_seats: seats,
      p_visibility: visibility,
      p_guild: guild,
      p_marker: markerId,
      p_project: projectId,
      p_cover: cover,
      p_hold_seconds: seatHoldSeconds(),
      p_approval: input.approval ?? false,
      p_public_list: input.publicList ?? false,
    })) as string;
    if (old?.coverMediaId && old.coverMediaId !== cover)
      await detachMedia("event", saved, old.coverMediaId);
    return saved;
  } catch (e) {
    await discardUnpublishedMedia(uploaded);
    throw e;
  }
}

export async function saveEventResults(
  viewer: Viewer,
  id: string,
  input: {
    text: string;
    winners: { user: string; place: number; note: string }[];
    uploads: string[];
  },
) {
  if (!viewer.userId || !viewer.canPublish)
    throw new SocialError("event_forbidden");
  if (!EVENT_ID.test(id)) throw new SocialError("event_not_found");
  if (
    input.text.length > 2000 ||
    input.winners.length > MAX_WINNERS ||
    input.winners.some(
      (w) =>
        !EVENT_ID.test(w.user) ||
        !Number.isInteger(w.place) ||
        w.place < 1 ||
        w.place > MAX_WINNERS ||
        w.note.length > 120,
    )
  )
    throw new SocialError("event_winner_invalid");
  if (input.uploads.length > MAX_EVENT_IMAGES)
    throw new SocialError("too_many_images");
  let uploaded: MediaRow[] = [];
  try {
    if (input.uploads.length)
      uploaded = await ingestUploads(viewer.userId, input.uploads, "public");
    await call("event_results_save", {
      p_user: viewer.userId,
      p_event: id,
      p_text: input.text,
      p_winners: input.winners,
      p_media: uploaded.map((m) => m.id),
    });
  } catch (e) {
    await discardUnpublishedMedia(uploaded);
    throw e;
  }
}

export async function removeEventImage(
  viewer: Viewer,
  id: string,
  mediaId: string,
) {
  const e = await getEvent(viewer, id, false);
  if (!e || e.organizerId !== viewer.userId || mediaId === e.coverMediaId)
    throw new SocialError("event_not_found");
  await detachMedia("event", id, mediaId);
}

type Row = Record<string, unknown>;

async function hydrate(rows: Row[], viewer: Viewer): Promise<EventView[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id as string);
  const [{ data: signups, error }, organizers] = await Promise.all([
    db().rpc("event_signup_summary", { p_ids: ids, p_user: viewer.userId }),
    authorsOf([...new Set(rows.map((r) => r.organizer_id as string))]),
  ]);
  if (error) throw new Error(`event attendance: ${error.message}`);
  const attendance = new Map<
    string,
    {
      attendees: number;
      joined: boolean;
      reserved: number;
      waiting: boolean;
      offered_until: string | null;
      requested: boolean;
      requests: number;
    }
  >(signups.map((row: { event_id: string }) => [row.event_id, row]));
  const now = Date.now();
  return rows.map((r) => {
    const signup = attendance.get(r.id as string);
    const start = Date.parse(r.starts_at as string);
    const duration = r.duration_minutes as number;
    return {
      id: r.id as string,
      title: r.title as string,
      description: r.description as string,
      startsAt: r.starts_at as string,
      endsAt: new Date(start + duration * 60_000).toISOString(),
      durationMinutes: duration,
      place: r.place as string,
      category: r.category as EventCategory,
      seatsLimit: (r.seats_limit as number | null) ?? null,
      attendees: signup?.attendees ?? 0,
      joined: signup?.joined ?? false,
      organizerId: r.organizer_id as string,
      organizerName:
        organizers.get(r.organizer_id as string)?.name ?? "Организатор",
      organizerNick: organizers.get(r.organizer_id as string)?.nick ?? null,
      organizerTz: r.organizer_tz as string,
      cancelled: r.cancelled_at !== null,
      cancelReason: (r.cancel_reason as string | null) ?? null,
      rescheduledFrom: (r.rescheduled_from as string | null) ?? null,
      past: start + duration * 60_000 <= now,
      started: start <= now,
      canManage: r.organizer_id === viewer.userId || viewer.canModerate,
      visibility: r.visibility as EventVisibility,
      markerId: r.marker_id as string | null,
      projectId: r.project_id as string | null,
      sequence: r.calendar_sequence as number,
      updatedAt: (r.calendar_updated_at ?? r.created_at) as string,
      reserved: signup?.reserved ?? 0,
      waiting: signup?.waiting ?? false,
      offeredUntil: signup?.offered_until ?? null,
      rules: r.rules as string,
      coverMediaId: r.cover_media_id as string | null,
      results: r.results as string,
      hasResults: r.results_at !== null,
      approval: r.approval as boolean,
      publicList: r.public_list as boolean,
      requested: signup?.requested ?? false,
      requests: signup?.requests ?? 0,
    };
  });
}

export function calendarEnabled() {
  return isEnabled("ff_p1b_social") && isEnabled("ff_community_events");
}

function eventQuery(
  viewer: Viewer,
  filters: {
    from?: Date;
    to?: Date;
    id?: string;
    joined?: boolean;
  } = {},
  staff = viewer.canModerate,
) {
  return db().rpc("read_events", {
    p_user: viewer.userId,
    p_staff: staff,
    p_from: filters.from?.toISOString() ?? null,
    p_to: filters.to?.toISOString() ?? null,
    p_id: filters.id ?? null,
    p_joined: filters.joined ?? false,
  });
}

export async function getEvent(
  viewer: Viewer,
  id: string,
  staff = viewer.canModerate,
) {
  if (!EVENT_ID.test(id)) return null;
  const { data, error } = await eventQuery(viewer, { id }, staff).maybeSingle();
  if (error) throw new Error(`event lookup: ${error.message}`);
  return data ? (await hydrate([data as Row], viewer))[0] : null;
}

export async function listJoinedEvents(userId: string, limit = 250) {
  const viewer: Viewer = {
    userId,
    cls: "user",
    canPublish: false,
    canModerate: false,
  };
  const { data, error } = await eventQuery(viewer, {
    // Keep recent cancellations in the subscription for calendar clients to reconcile.
    from: new Date(Date.now() - 30 * 86_400_000),
    joined: true,
  }).limit(limit);
  if (error) throw new Error(`my events: ${error.message}`);
  return hydrate(data ?? [], viewer);
}

/** Events that start inside [from, to), soonest first. */
export async function listEventsBetween(viewer: Viewer, from: Date, to: Date) {
  const { data, error } = await eventQuery(viewer, { from, to }).limit(200);
  if (error) throw new Error(`events: ${error.message}`);
  return hydrate(data ?? [], viewer);
}

/** Upcoming (and currently running) events for the chronological list. */
export async function listUpcoming(viewer: Viewer, limit = 50) {
  const { data, error } = await eventQuery(viewer, {
    from: new Date(Date.now() - 86_400_000),
  }).limit(limit + 20);
  if (error) throw new Error(`events: ${error.message}`);
  const all = await hydrate(data ?? [], viewer);
  return all.filter((e) => !e.past).slice(0, limit);
}

/** The latest events that are over, newest first. */
export async function listPast(viewer: Viewer, limit: number) {
  const { data, error } = await eventQuery(viewer, { to: new Date() })
    .is("cancelled_at", null)
    .order("starts_at", { ascending: false })
    .limit(limit + 5);
  if (error) throw new Error(`past events: ${error.message}`);
  const all = await hydrate(data ?? [], viewer);
  return all.filter((e) => e.past).slice(0, limit);
}

/** The project the players gather for, while it is still open to see. */
export async function eventProject(e: EventView) {
  if (!e.projectId || !isEnabled("ff_p1a")) return null;
  const { data, error } = await db()
    .from("projects")
    .select("id, title")
    .eq("id", e.projectId)
    .neq("status", "cancelled")
    .maybeSingle();
  if (error) throw new Error(`event project: ${error.message}`);
  return data as { id: string; title: string } | null;
}

export type EventResults = {
  winners: {
    userId: string;
    place: number;
    name: string;
    nick: string | null;
    note: string;
  }[];
  images: string[];
};

/** Places and pictures of a finished event. The caller has checked that the viewer sees the event. */
export async function getEventResults(e: EventView): Promise<EventResults> {
  const [places, pictures] = await Promise.all([
    db()
      .from("event_results")
      .select("user_id, place, note")
      .eq("event_id", e.id)
      .order("place")
      .order("user_id"),
    db()
      .from("media_attachments")
      .select("media_id, media!inner(id)")
      .eq("target_type", "event")
      .eq("target_id", e.id)
      .eq("media.moderation_status", "approved")
      .is("media.deleted_at", null)
      .order("position"),
  ]);
  if (places.error || pictures.error)
    throw new Error(
      `event results: ${(places.error ?? pictures.error)!.message}`,
    );
  const names = await authorsOf(places.data.map((r) => r.user_id));
  return {
    winners: places.data.map((r) => ({
      userId: r.user_id,
      place: r.place,
      note: r.note,
      name: names.get(r.user_id)?.name ?? "Игрок",
      nick: names.get(r.user_id)?.nick ?? null,
    })),
    images: pictures.data
      .map((r) => r.media_id as string)
      .filter((id) => id !== e.coverMediaId),
  };
}

const peopleOf = async (table: string, eventId: string) => {
  const { data, error } = await db()
    .from(table)
    .select("user_id")
    .eq("event_id", eventId)
    .order("created_at")
    .limit(500);
  if (error) throw new Error(`${table}: ${error.message}`);
  const ids = data.map((r) => r.user_id as string);
  const names = await authorsOf(ids);
  return ids.flatMap((id) => names.get(id) ?? []);
};

/** Who signed up: for the organiser, and for signed-in players when the organiser opened the list. */
export const attendeesOf = async (viewer: Viewer, e: EventView) =>
  e.organizerId === viewer.userId || (e.publicList && viewer.userId)
    ? peopleOf("event_attendees", e.id)
    : [];

/** Who waits for the answer of the organiser. */
export const requestsOf = async (viewer: Viewer, e: EventView) =>
  e.organizerId === viewer.userId && e.requests > 0
    ? peopleOf("event_requests", e.id)
    : [];

export async function answerEventRequest(
  viewer: Viewer,
  eventId: string,
  playerId: string,
  accept: boolean,
) {
  if (!viewer.userId || !viewer.canPublish)
    throw new SocialError("event_forbidden");
  if (!EVENT_ID.test(eventId) || !EVENT_ID.test(playerId))
    throw new SocialError("event_not_found");
  await call("event_request_answer", {
    p_user: viewer.userId,
    p_event: eventId,
    p_player: playerId,
    p_accept: accept,
  });
}

export async function nextEvent(viewer: Viewer) {
  const [first] = await listUpcoming(viewer, 5).then((l) =>
    l.filter((e) => !e.cancelled),
  );
  return first ?? null;
}

async function mapRpc(error: { message: string; code?: string } | null) {
  if (!error) return;
  if (RPC_ERRORS.has(error.message))
    throw new SocialError(
      error.message === "forbidden" ? "event_forbidden" : error.message,
    );
  throw new Error(`event rpc: ${error.message}`);
}

export async function joinEvent(viewer: Viewer, eventId: string) {
  await changeEventSignup(viewer, eventId, "join");
}

export async function leaveEvent(viewer: Viewer, eventId: string) {
  await changeEventSignup(viewer, eventId, "leave");
}

export async function inviteEventPlayer(
  viewer: Viewer,
  eventId: string,
  nick: string,
) {
  if (!viewer.userId || !viewer.canPublish)
    throw new SocialError("event_forbidden");
  if (!EVENT_ID.test(eventId) || !/^[A-Za-z0-9_]{3,16}$/.test(nick))
    throw new SocialError("event_invite_unavailable");
  const { error } = await db().rpc("invite_calendar_player", {
    p_user: viewer.userId,
    p_event: eventId,
    p_nick: nick,
  });
  await mapRpc(error);
}

export async function changeEventSignup(
  viewer: Viewer,
  eventId: string,
  action: "join" | "leave" | "waitlist" | "confirm" | "leave_waitlist",
) {
  if (
    !viewer.userId ||
    (!viewer.canPublish && action !== "leave" && action !== "leave_waitlist")
  )
    throw new SocialError("event_forbidden");
  if (!EVENT_ID.test(eventId)) throw new SocialError("event_not_found");
  const { error } = await db().rpc("event_signup", {
    p_user: viewer.userId,
    p_event: eventId,
    p_action: action,
    p_staff: viewer.canModerate,
    p_hold_seconds: seatHoldSeconds(),
  });
  await mapRpc(error);
}

async function manageable(viewer: Viewer, eventId: string) {
  if (!viewer.userId || !viewer.canPublish)
    throw new SocialError("event_forbidden");
  if (!EVENT_ID.test(eventId)) throw new SocialError("event_not_found");
  const { data: e } = await db()
    .from("events")
    .select("id, organizer_id, starts_at, duration_minutes, cancelled_at")
    .eq("id", eventId)
    .maybeSingle();
  if (!e) throw new SocialError("event_not_found");
  const own = e.organizer_id === viewer.userId;
  if (!own && !viewer.canModerate) throw new SocialError("event_forbidden");
  if (e.cancelled_at) throw new SocialError("event_cancelled");
  if (
    Date.parse(e.starts_at as string) +
      (e.duration_minutes as number) * 60_000 <=
    Date.now()
  )
    throw new SocialError("event_past");
  return { own, startsAt: e.starts_at as string };
}

export async function rescheduleEvent(
  viewer: Viewer,
  eventId: string,
  startsAt: string,
) {
  const { own, startsAt: old } = await manageable(viewer, eventId);
  const start = Date.parse(startsAt);
  if (!Number.isFinite(start)) throw new SocialError("event_invalid");
  if (start <= Date.now()) throw new SocialError("event_past_date");
  const next = new Date(start).toISOString();
  if (Date.parse(old) === start) return;
  const { data, error } = await db()
    .from("events")
    .update({ starts_at: next, rescheduled_from: old })
    .eq("id", eventId)
    .eq("starts_at", old)
    .is("cancelled_at", null)
    .select("id");
  if (error) throw new Error(`event update: ${error.message}`);
  if (!data.length) throw new SocialError("event_changed");
  await writeAudit(
    viewer.userId!,
    own ? "event.rescheduled" : "event.rescheduled_by_moderator",
    { event_id: eventId, from: old, to: next },
  );
}

export async function cancelEvent(
  viewer: Viewer,
  eventId: string,
  reason: string,
) {
  const { own } = await manageable(viewer, eventId);
  const text = reason.trim().slice(0, 500);
  if (!own && text.length < 3) throw new SocialError("reason_too_short");
  const { data, error } = await db()
    .from("events")
    .update({
      cancelled_at: new Date().toISOString(),
      cancel_reason: text || null,
    })
    .eq("id", eventId)
    .is("cancelled_at", null)
    .select("id");
  if (error) throw new Error(`event cancellation: ${error.message}`);
  if (!data.length) throw new SocialError("event_changed");
  await writeAudit(
    viewer.userId!,
    own ? "event.cancelled" : "event.cancelled_by_moderator",
    { event_id: eventId, reason: text || null },
  );
}
