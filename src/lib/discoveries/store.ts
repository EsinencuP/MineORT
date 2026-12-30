import "server-only";
import { db } from "@/lib/supabase-admin";
import { ARTICLES, DISCOVERIES, type Discovery } from "./catalogue";

/** How many biomes and structures a player has been to. The caller checks who may know it. */
export async function discoveriesOf(userId: string) {
  const { data, error } = await db().rpc("wiki_facts", {
    p_user: userId,
    p_rank: 0,
    p_articles: ARTICLES,
  });
  if (error) throw new Error(`discoveries: ${error.message}`);
  const mine = new Set(
    (data as { article: string; mine_at: string | null }[])
      .filter((r) => r.mine_at)
      .map((r) => r.article),
  );
  const count = (kind: Discovery["kind"]) => {
    const all = DISCOVERIES.filter((d) => d.kind === kind);
    const found = all.filter((d) => mine.has(d.code)).length;
    return found ? `${found} из ${all.length}` : null;
  };
  return { biomes: count("biome"), structures: count("structure") };
}
