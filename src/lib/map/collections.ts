import "server-only";
import { isEnabled } from "@/lib/flags";
import { SocialError } from "@/lib/social/errors";
import { EVENT_ID } from "@/lib/social/events";
import { writeAudit } from "@/lib/audit";
import { db } from "@/lib/supabase-admin";
import { DIMS, type Dim } from "./dims";
import type { MarkerViewer } from "./marker-rules";
import { getMarkersForCollection, listMarkers } from "./markers";

export const collectionsEnabled = () =>
  isEnabled("ff_p1c_atlas") && isEnabled("ff_community_collections");
export const MAX_PLACES = 24;

export type Collection = {
  id: string;
  author_id: string;
  title: string;
  description: string;
  visibility: "public" | "private";
  marker_ids: string[];
};
const COLS = "id,author_id,title,description,visibility,marker_ids";

function visibleCollections(userId: string | null) {
  const query = db().from("map_collections").select(COLS);
  return userId
    ? query.or(`visibility.eq.public,author_id.eq.${userId}`)
    : query.eq("visibility", "public");
}

export async function getCollection(userId: string | null, id: string) {
  if (!collectionsEnabled() || !EVENT_ID.test(id)) return null;
  const { data, error } = await visibleCollections(userId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`atlas collection: ${error.message}`);
  return data as Collection | null;
}

export async function listCollections(userId: string | null) {
  const { data, error } = await visibleCollections(userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(`atlas collections: ${error.message}`);
  return data as Collection[];
}

export type PlaceOption = { id: string; name: string; icon: string; dim: Dim };

/** Every named place this person sees on the map, to choose from. */
export async function placeOptions(v: MarkerViewer): Promise<PlaceOption[]> {
  const all = await Promise.all(DIMS.map((dim) => listMarkers(v, dim)));
  return all
    .flat()
    .map(({ id, name, icon, dim }) => ({ id, name, icon, dim }))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

export type CollectionInput = {
  title: string;
  description: string;
  visibility: "public" | "private";
  /** In the order in which they are shown. */
  places: string[];
};

/** Creates a collection, or changes one of the player's own when `id` is given. */
export async function saveCollection(
  v: MarkerViewer,
  id: string | null,
  input: CollectionInput,
) {
  if (!collectionsEnabled() || !v.userId || !(v.member || v.staff))
    throw new SocialError("forbidden");
  const places = [...new Set(input.places)];
  if (
    input.title.length < 3 ||
    input.title.length > 80 ||
    input.description.length > 500 ||
    !places.length ||
    places.length > MAX_PLACES ||
    places.some((place) => !EVENT_ID.test(place))
  )
    throw new SocialError("collection_invalid");
  if ((await getMarkersForCollection(v, places)).length !== places.length)
    throw new SocialError("collection_place_gone");
  const row = {
    title: input.title,
    description: input.description,
    visibility: input.visibility,
    marker_ids: places,
  };
  const table = db().from("map_collections");
  const { data, error } = id
    ? await table
        .update(row)
        .eq("id", id)
        .eq("author_id", v.userId)
        .select("id")
    : await table.insert({ ...row, author_id: v.userId }).select("id");
  if (error) throw new Error(`save atlas collection: ${error.message}`);
  if (!data.length) throw new SocialError("collection_not_found");
  return data[0].id as string;
}

/** The author removes the collection, or a moderator does. The markers stay on the map. */
export async function deleteCollection(v: MarkerViewer, id: string) {
  const collection = v.userId ? await getCollection(v.userId, id) : null;
  const own = collection?.author_id === v.userId;
  if (!collection || !(own || v.moderator))
    throw new SocialError("collection_not_found");
  const { error } = await db().from("map_collections").delete().eq("id", id);
  if (error) throw new Error(`delete atlas collection: ${error.message}`);
  if (!own)
    await writeAudit(v.userId!, "collection.deleted_by_moderator", {
      collection_id: id,
      title: collection.title,
      author_id: collection.author_id,
    });
}
