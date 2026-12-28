"use server";

import {
  answerBuildInvite,
  inviteBuildAuthor,
  likeBuild,
  removeBuild,
  removeBuildImage,
  reportBuild,
  saveBuild,
} from "@/lib/social/builds";
import { run, str, strs } from "./run";

const FLAG = "ff_community_builds" as const;
const idOf = (formData: FormData) => str(formData.get("build_id"));
const page = (id: string) => `/social/builds/${id}`;

export async function saveBuildAction(formData: FormData) {
  const id = idOf(formData) || null;
  return run(
    formData,
    id ? `${page(id)}/edit` : "/social/builds/new",
    id ? "saved" : "created",
    (viewer) =>
      saveBuild(viewer, id, {
        title: str(formData.get("title")),
        description: str(formData.get("description")),
        category: str(formData.get("category")),
        markerId: str(formData.get("marker_id")),
        projectId: str(formData.get("project_id")),
        uploads: strs(formData, "upload"),
      }),
    FLAG,
    page,
  );
}

export async function removeBuildImageAction(formData: FormData) {
  const id = idOf(formData);
  return run(
    formData,
    `${page(id)}/edit`,
    "image_removed",
    (viewer) => removeBuildImage(viewer, id, str(formData.get("media_id"))),
    FLAG,
  );
}

export async function inviteBuildAuthorAction(formData: FormData) {
  const id = idOf(formData);
  return run(
    formData,
    `${page(id)}/edit`,
    "invited",
    (viewer) => inviteBuildAuthor(viewer, id, str(formData.get("nick"))),
    FLAG,
  );
}

export async function answerBuildInviteAction(formData: FormData) {
  const id = idOf(formData);
  const accept = formData.get("answer") === "yes";
  return run(
    formData,
    page(id),
    accept ? "accepted" : "declined",
    (viewer) => answerBuildInvite(viewer, id, accept),
    FLAG,
  );
}

export async function likeBuildAction(formData: FormData) {
  const id = idOf(formData);
  return run(
    formData,
    page(id),
    "liked",
    (viewer) => likeBuild(viewer, id),
    FLAG,
  );
}

export async function reportBuildAction(formData: FormData) {
  const id = idOf(formData);
  return run(
    formData,
    page(id),
    "reported",
    (viewer) => reportBuild(viewer, id, str(formData.get("reason"))),
    FLAG,
  );
}

export async function removeBuildAction(formData: FormData) {
  const mode = formData.get("mode") === "hide" ? "hide" : "delete";
  return run(
    formData,
    "/social/builds",
    mode === "hide" ? "hidden" : "deleted",
    (viewer) =>
      removeBuild(viewer, idOf(formData), mode, str(formData.get("reason"))),
    FLAG,
  );
}
