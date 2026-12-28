import "server-only";
import { rankOf } from "@/lib/community/profile";
import { isEnabled } from "@/lib/flags";
import { canSee, type MarkerRow } from "@/lib/map/marker-rules";
import { getMarkerViewer } from "@/lib/map/markers";
import { toPlace } from "@/lib/social/builds";
import type { Viewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";
import { wikiKind, type WikiEntry } from "./catalogue";

export type WikiFacts = {
  visitors: number;
  firstAt: string;
  /** Null when the player keeps their discoveries to themselves. */
  finder: string | null;
  mineAt: string | null;
};

/** What the server knows about these articles; one nobody has been to is not in the answer. */
export async function wikiFacts(viewer: Viewer, entries: WikiEntry[]) {
  const { data, error } = await db().rpc("wiki_facts", {
    p_user: viewer.userId,
    p_rank: rankOf(viewer),
    p_articles: entries.map((e) => ({
      code: e.code,
      kind: wikiKind(e),
      covers: e.covers,
    })),
  });
  if (error) throw new Error(`wiki facts: ${error.message}`);
  return new Map<string, WikiFacts>(
    (
      data as {
        article: string;
        visitors: number;
        first_at: string;
        finder: string | null;
        mine_at: string | null;
      }[]
    ).map((r) => [
      r.article,
      {
        visitors: r.visitors,
        firstAt: r.first_at,
        finder: r.finder,
        mineAt: r.mine_at,
      },
    ]),
  );
}

/** Markers connected with the article, out of those the viewer may see. */
export async function wikiPlaces(code: string) {
  if (!isEnabled("ff_p1c_atlas")) return [];
  const v = await getMarkerViewer();
  const { data, error } = await db()
    .from("map_markers")
    .select("*")
    .eq("wiki_code", code)
    .is("deleted_at", null)
    .order("created_at")
    .limit(50);
  if (error) throw new Error(`wiki places: ${error.message}`);
  return (data as MarkerRow[])
    .filter((m) => canSee(v, m))
    .slice(0, 6)
    .map(toPlace);
}
