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
import { run, str } from "./run";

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
  return run(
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
  return run(formData, `/social/projects/${id}`, "saved", (viewer) =>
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
    (viewer) => removeSupporter(viewer, id, str(formData.get("nick"))),
  );
}

export async function cancelProjectAction(formData: FormData) {
  const id = str(formData.get("project_id"));
  return run(formData, `/social/projects/${id}`, "cancelled", (viewer) =>
    cancelProject(viewer, id, str(formData.get("reason"))),
  );
}
