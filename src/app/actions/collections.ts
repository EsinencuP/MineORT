"use server";

import { deleteCollection, saveCollection } from "@/lib/map/collections";
import { getMarkerViewer } from "@/lib/map/markers";
import { run, str, strs } from "./run";

const LIST = "/map/collections";
const FLAG = "ff_community_collections";

export async function saveCollectionAction(formData: FormData) {
  const id = str(formData.get("collection_id")) || null;
  return run(
    formData,
    id ? `${LIST}/${id}/edit` : `${LIST}/new`,
    "saved",
    async () =>
      saveCollection(await getMarkerViewer(), id, {
        title: str(formData.get("title")),
        description: str(formData.get("description")),
        visibility:
          str(formData.get("visibility")) === "public" ? "public" : "private",
        places: strs(formData, "place"),
      }),
    FLAG,
    (saved) => `${LIST}/${saved}`,
  );
}

export async function deleteCollectionAction(formData: FormData) {
  const id = str(formData.get("collection_id"));
  return run(
    formData,
    `${LIST}/${id}`,
    "deleted",
    async () => deleteCollection(await getMarkerViewer(), id),
    FLAG,
    () => LIST,
  );
}
