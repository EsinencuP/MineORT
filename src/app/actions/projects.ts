"use server";

import {
  addNeed,
  cancelProject,
  createProject,
  joinSupport,
  leaveSupport,
  removeNeed,
  removeSupporter,
  updateNeed,
  updateProject,
} from "@/lib/projects/store";
import {
  addUpdate,
  contribute,
  decideContribution,
  raiseStage,
  removeStage,
  removeUpdate,
  saveStage,
  setRoute,
} from "@/lib/projects/work";
import { run, runForm, str } from "./run";

const int = (v: FormDataEntryValue | null) => {
  const s = str(v);
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.trunc(n) : Number.NaN;
};

function needsFrom(formData: FormData) {
  const titles = formData
    .getAll("need_title")
    .map((v) => (typeof v === "string" ? v : ""));
  const qty = formData
    .getAll("need_qty")
    .map((v) => (typeof v === "string" ? v : ""));
  const units = formData
    .getAll("need_unit")
    .map((v) => (typeof v === "string" ? v : ""));
  return titles.map((title, i) => ({
    title,
    quantity: qty[i] ? Number(qty[i]) : null,
    unit: units[i] ?? "",
  }));
}

function fieldsFrom(formData: FormData) {
  return {
    title: str(formData.get("title")),
    description: str(formData.get("description")),
    place: str(formData.get("place")),
    dimension: str(formData.get("dimension")),
    x: int(formData.get("x")),
    y: int(formData.get("y")),
    z: int(formData.get("z")),
    coverMediaId: str(formData.get("cover_media_id")) || null,
    maxSupporters: int(formData.get("max_supporters")),
  };
}

export async function createProjectAction(formData: FormData) {
  return runForm(
    formData,
    "/social/projects/new",
    "created",
    (viewer) =>
      createProject(viewer, {
        ...fieldsFrom(formData),
        needs: needsFrom(formData),
      }),
    "ff_p1a",
    (id) => `/social/projects/${id}`,
  );
}

export async function updateProjectAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return runForm(formData, `/social/projects/${id}`, "saved", (viewer) =>
    updateProject(viewer, id, fieldsFrom(formData)),
  );
}

export async function setProjectStatusAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(formData, `/social/projects/${id}`, "status", (viewer) =>
    updateProject(viewer, id, { status: str(formData.get("status")) }),
  );
}

export async function addNeedAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(formData, `/social/projects/${id}`, "need_added", (viewer) =>
    addNeed(viewer, id, {
      title: str(formData.get("title")),
      quantity: int(formData.get("quantity")),
      unit: str(formData.get("unit")),
    }),
  );
}

export async function updateNeedAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  const done = formData.get("mark");
  return run(formData, `/social/projects/${id}`, "need_saved", (viewer) =>
    updateNeed(
      viewer,
      str(formData.get("need_id")),
      done === "done"
        ? { done: true }
        : done === "undone"
          ? { done: false }
          : { quantityDone: Number(str(formData.get("quantity_done"))) },
    ),
  );
}

export async function removeNeedAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(formData, `/social/projects/${id}`, "need_removed", (viewer) =>
    removeNeed(viewer, str(formData.get("need_id"))),
  );
}

export async function joinSupportAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(formData, `/social/projects/${id}`, "joined", (viewer) =>
    joinSupport(viewer, id, {
      needId: str(formData.get("need_id")) || null,
      quantity: int(formData.get("quantity")),
      note: str(formData.get("note")),
    }),
  );
}

export async function contributeAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(formData, `/social/projects/${id}`, "contributed", (viewer) =>
    contribute(viewer, id, {
      needId: str(formData.get("need_id")),
      quantity: int(formData.get("quantity")),
      note: str(formData.get("note")),
    }),
  );
}

export async function decideContributionAction(formData: FormData) {
  const accept = formData.get("answer") === "yes";
  return run(
    formData,
    `/social/projects/${str(formData.get("project_id"))}`,
    accept ? "confirmed" : "declined",
    (viewer) =>
      decideContribution(
        viewer,
        str(formData.get("contribution_id")),
        accept,
        int(formData.get("quantity")),
      ),
  );
}

export async function addProjectUpdateAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(formData, `/social/projects/${id}`, "news_added", (viewer) =>
    addUpdate(viewer, id, str(formData.get("body"))),
  );
}

export async function removeProjectUpdateAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(formData, `/social/projects/${id}`, "news_removed", (viewer) =>
    removeUpdate(viewer, id, str(formData.get("update_id"))),
  );
}

/** One form per stage: the pressed button says what to do with it. */
export async function stageAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  const stage = str(formData.get("stage_id"));
  const mode = str(formData.get("mode"));
  return run(formData, `/social/projects/${id}/edit`, "stages", (viewer) =>
    mode === "remove"
      ? removeStage(viewer, id, stage)
      : mode === "raise"
        ? raiseStage(viewer, id, stage)
        : saveStage(viewer, id, stage, {
            title: str(formData.get("title")),
            note: str(formData.get("note")),
            status: str(formData.get("status")),
            markerId: str(formData.get("marker_id")),
          }),
  );
}

export async function setRouteAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(formData, `/social/projects/${id}/edit`, "route", (viewer) =>
    setRoute(
      viewer,
      id,
      str(formData.get("marker_id")),
      int(formData.get("done")) ?? 0,
    ),
  );
}

export async function leaveSupportAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(formData, `/social/projects/${id}`, "left", (viewer) =>
    leaveSupport(viewer, id),
  );
}

export async function removeSupporterAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(
    formData,
    `/social/projects/${id}`,
    "supporter_removed",
    (viewer) => removeSupporter(viewer, id, str(formData.get("user_id"))),
  );
}

export async function cancelProjectAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(formData, `/social/projects/${id}`, "cancelled", (viewer) =>
    cancelProject(viewer, id, str(formData.get("reason"))),
  );
}
