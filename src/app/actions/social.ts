"use server";

import { requireFlag, type FlagName } from "@/lib/flags";
import {
  addToGallery,
  deleteGalleryItem,
  moderateMedia,
  reportMedia,
  updateGalleryItem,
} from "@/lib/social/gallery";
import {
  createPost,
  decideReport,
  deletePost,
  editPost,
  reportPost,
  setPinned,
  toggleLike,
} from "@/lib/social/store";
import {
  answerEventRequest,
  cancelEvent,
  changeEventSignup,
  eventPath,
  joinEvent,
  inviteEventPlayer,
  leaveEvent,
  removeEventImage,
  rescheduleEvent,
  saveEvent,
  saveEventResults,
} from "@/lib/social/events";
import { castVote, closePoll, createPoll } from "@/lib/social/polls";
import { run, str, strs } from "./run";

const visibilityOf = (v: string): "public" | "private" =>
  v === "private" ? "private" : "public";

const LINKED = {
  calendar: "event",
  projects: "project",
  builds: "build",
} as const;

function linkedObject(value: string) {
  const path = URL.parse(value, "https://mineort.invalid");
  const marker = path?.pathname === "/map" ? path.searchParams.get("m") : null;
  if (marker) return { type: "marker" as const, id: marker };
  const collection = /^\/map\/collections\/([0-9a-f-]+)$/i.exec(
    path?.pathname ?? "",
  );
  if (collection) return { type: "collection" as const, id: collection[1] };
  const match = /^\/social\/(calendar|projects|builds)\/([0-9a-f-]+)$/i.exec(
    path?.pathname ?? "",
  );
  return match
    ? {
        type: LINKED[match[1].toLowerCase() as keyof typeof LINKED],
        id: match[2],
      }
    : null;
}

export async function publishPostAction(formData: FormData) {
  return run(formData, "/social", "posted", (viewer) =>
    createPost(viewer, {
      body: str(formData.get("body")),
      linked: linkedObject(str(formData.get("linked"))),
      coverPosition: Number(formData.get("cover_position") ?? 1),
      captions: str(formData.get("captions")).split(/\r?\n/),
      kind: str(formData.get("kind")) === "news" ? "news" : "post",
      announce: formData.get("announce") === "on",
      visibility: visibilityOf(str(formData.get("visibility"))),
      pinned: formData.get("pinned") === "on",
      incomingPaths: strs(formData, "upload"),
      galleryMediaIds: strs(formData, "gallery_media"),
    }),
  );
}

export async function editPostAction(formData: FormData) {
  return run(formData, "/social", "edited", (viewer) =>
    editPost(viewer, str(formData.get("post_id")), str(formData.get("body"))),
  );
}

export async function deletePostAction(formData: FormData) {
  return run(formData, "/social", "deleted", (viewer) =>
    deletePost(
      viewer,
      str(formData.get("post_id")),
      str(formData.get("reason")),
    ),
  );
}

export async function pinPostAction(formData: FormData) {
  return run(formData, "/social", "pinned", (viewer) =>
    setPinned(
      viewer,
      str(formData.get("post_id")),
      formData.get("pin") === "1",
    ),
  );
}

export async function likePostAction(formData: FormData) {
  return run(formData, "/social", "liked", (viewer) =>
    toggleLike(viewer, str(formData.get("post_id"))),
  );
}

export async function reportPostAction(formData: FormData) {
  return run(formData, "/social", "reported", (viewer) =>
    reportPost(
      viewer,
      str(formData.get("post_id")),
      str(formData.get("reason")),
    ),
  );
}

export async function addToGalleryAction(formData: FormData) {
  return run(formData, "/social/gallery?mine=1", "added", (viewer) =>
    addToGallery(viewer, strs(formData, "upload"), {
      // empty captions are kept, so that they stay aligned with their files
      captions: formData
        .getAll("caption")
        .map((v) => (typeof v === "string" ? v : "")),
      category: str(formData.get("category")),
      visibility: visibilityOf(str(formData.get("visibility"))),
    }),
  );
}

export async function updateGalleryItemAction(formData: FormData) {
  return run(formData, "/social/gallery?mine=1", "saved", (viewer) =>
    updateGalleryItem(viewer, str(formData.get("media_id")), {
      caption: str(formData.get("caption")),
      category: str(formData.get("category")),
      visibility: str(formData.get("visibility")) || undefined,
    }),
  );
}

export async function galleryVisibilityAction(formData: FormData) {
  return run(formData, "/social/gallery?mine=1", "visibility", (viewer) =>
    updateGalleryItem(viewer, str(formData.get("media_id")), {
      visibility: visibilityOf(str(formData.get("visibility"))),
    }),
  );
}

export async function deleteGalleryItemAction(formData: FormData) {
  return run(formData, "/social/gallery?mine=1", "removed", (viewer) =>
    deleteGalleryItem(viewer, str(formData.get("media_id"))),
  );
}

export async function reportMediaAction(formData: FormData) {
  return run(formData, "/social/gallery", "reported", (viewer) =>
    reportMedia(
      viewer,
      str(formData.get("media_id")),
      str(formData.get("reason")),
    ),
  );
}

export async function moderateMediaAction(formData: FormData) {
  const a = str(formData.get("action"));
  const action = a === "unhide" || a === "delete" ? a : "hide";
  return run(formData, "/social/gallery", "moderated", (viewer) =>
    moderateMedia(
      viewer,
      str(formData.get("media_id")),
      action,
      str(formData.get("reason")),
    ),
  );
}

export async function decideReportAction(formData: FormData) {
  const d = str(formData.get("decision"));
  const decision = d === "hide" || d === "delete" ? d : "dismiss";
  return run(formData, "/admin/moderation", "decided", (viewer) =>
    decideReport(
      viewer,
      str(formData.get("report_id")),
      decision,
      str(formData.get("note")),
    ),
  );
}

/* ---------------- polls and events (wave P1b) ---------------- */
const P1B: FlagName = "ff_p1b_social";
const num = (v: FormDataEntryValue | null) => {
  const n = Number.parseInt(str(v), 10);
  return Number.isFinite(n) ? n : null;
};

export async function createPollAction(formData: FormData) {
  return run(
    formData,
    "/social/polls",
    "created",
    (viewer) =>
      createPoll(viewer, {
        question: str(formData.get("question")),
        options: strs(formData, "option"),
        closesAt: str(formData.get("closes_at")),
        multiChoice: formData.get("multi") === "on",
        maxChoices: num(formData.get("max_choices")),
        allowChange: formData.get("allow_change") === "on",
        resultsAfterClose: formData.get("results") === "after_close",
      }),
    P1B,
  );
}

export async function castVoteAction(formData: FormData) {
  return run(
    formData,
    "/social/polls",
    formData.get("change") === "1" ? "changed" : "voted",
    (viewer) =>
      castVote(
        viewer,
        str(formData.get("poll_id")),
        strs(formData, "choice"),
        formData.get("change") === "1",
      ),
    P1B,
  );
}

export async function closePollAction(formData: FormData) {
  return run(
    formData,
    "/social/polls",
    "closed",
    (viewer) => closePoll(viewer, str(formData.get("poll_id"))),
    P1B,
  );
}

/** Creates an event, or changes the one named by `event_id`. */
export async function saveEventAction(formData: FormData) {
  const id = str(formData.get("event_id")) || null;
  return run(
    formData,
    id ? `/social/calendar/${id}/edit` : "/social/calendar/new",
    id ? "saved" : "created",
    (viewer) =>
      saveEvent(viewer, id, {
        title: str(formData.get("title")),
        description: str(formData.get("description")),
        rules: str(formData.get("rules")),
        startsAt: str(formData.get("starts_at")),
        tz: str(formData.get("tz")),
        durationMinutes: num(formData.get("duration")) ?? 60,
        place: str(formData.get("place")),
        category: str(formData.get("category")),
        seatsLimit: num(formData.get("seats")),
        visibility: str(formData.get("visibility")),
        markerId: str(formData.get("marker_id")),
        projectId: str(formData.get("project_id")),
        upload: strs(formData, "upload")[0],
        dropCover: formData.get("drop_cover") === "on",
        approval: formData.get("approval") === "on",
        publicList: formData.get("public_list") === "on",
      }),
    P1B,
    eventPath,
  );
}

export async function saveEventResultsAction(formData: FormData) {
  const id = str(formData.get("event_id"));
  const notes = formData.getAll("winner_note").map(String);
  const places = formData.getAll("winner_place").map(Number);
  return run(
    formData,
    `/social/calendar/${id}/edit`,
    "results",
    (viewer) =>
      saveEventResults(viewer, id, {
        text: str(formData.get("results")),
        // every row is sent; those without a player are empty
        winners: formData.getAll("winner").flatMap((user, n) =>
          user
            ? [
                {
                  user: String(user),
                  place: places[n],
                  note: (notes[n] ?? "").trim(),
                },
              ]
            : [],
        ),
        uploads: strs(formData, "upload"),
      }),
    P1B,
    () => eventPath(id),
  );
}

export async function removeEventImageAction(formData: FormData) {
  const id = str(formData.get("event_id"));
  return run(
    formData,
    `/social/calendar/${id}/edit`,
    "image_removed",
    (viewer) => removeEventImage(viewer, id, str(formData.get("media_id"))),
    P1B,
  );
}

export async function joinEventAction(formData: FormData) {
  return run(
    formData,
    "/social/calendar",
    "joined",
    (viewer) => joinEvent(viewer, str(formData.get("event_id"))),
    P1B,
  );
}

export async function answerEventRequestAction(formData: FormData) {
  const accept = formData.get("answer") === "yes";
  return run(
    formData,
    "/social/calendar",
    accept ? "request_accepted" : "request_declined",
    (viewer) =>
      answerEventRequest(
        viewer,
        str(formData.get("event_id")),
        str(formData.get("player")),
        accept,
      ),
    P1B,
  );
}

export async function leaveEventAction(formData: FormData) {
  return run(
    formData,
    "/social/calendar",
    "left",
    (viewer) => leaveEvent(viewer, str(formData.get("event_id"))),
    P1B,
  );
}

export async function waitlistEventAction(formData: FormData) {
  await requireFlag("ff_community_events");
  const action = str(formData.get("event_action"));
  if (
    action !== "waitlist" &&
    action !== "confirm" &&
    action !== "leave_waitlist"
  )
    return;
  return run(
    formData,
    "/social/calendar",
    action,
    (viewer) =>
      changeEventSignup(viewer, str(formData.get("event_id")), action),
    P1B,
  );
}

export async function inviteEventPlayerAction(formData: FormData) {
  await requireFlag("ff_community_events");
  return run(
    formData,
    "/social/calendar",
    "invited",
    (viewer) =>
      inviteEventPlayer(
        viewer,
        str(formData.get("event_id")),
        str(formData.get("nick")),
      ),
    P1B,
  );
}

export async function rescheduleEventAction(formData: FormData) {
  return run(
    formData,
    "/social/calendar",
    "rescheduled",
    (viewer) =>
      rescheduleEvent(
        viewer,
        str(formData.get("event_id")),
        str(formData.get("starts_at")),
      ),
    P1B,
  );
}

export async function cancelEventAction(formData: FormData) {
  return run(
    formData,
    "/social/calendar",
    "cancelled",
    (viewer) =>
      cancelEvent(
        viewer,
        str(formData.get("event_id")),
        str(formData.get("reason")),
      ),
    P1B,
  );
}
