import "server-only";
import { authorsOf } from "@/lib/social/store";
import { db } from "@/lib/supabase-admin";
import { isEnabled } from "@/lib/flags";
import { playerStats } from "./activity";

export const progressEnabled = () => isEnabled("ff_community_progress");

export const PERSONAL_ACHIEVEMENTS = {
  marker: { title: "След на карте", rule: "Первая одобренная публичная метка" },
  cartographer: {
    title: "Картограф",
    rule: "Открыть район и опубликовать одобренную метку в нём",
  },
  raid_contribution: {
    title: "Вклад в стройку",
    rule: "Организатор подтвердил вклад в проектный рейд",
  },
};

export async function awardProgress(
  userId: string,
  code: keyof typeof PERSONAL_ACHIEVEMENTS,
) {
  if (!progressEnabled()) return;
  const { error } = await db().rpc("game_award", {
    p_user: userId,
    p_code: code,
  });
  if (error) throw new Error(`progress award: ${error.message}`);
  if (code === "marker") {
    const check = await db().rpc("game_check_cartographer", { p_user: userId });
    if (check.error)
      throw new Error(`cartographer award: ${check.error.message}`);
  }
}

export async function playerProgress(userId: string) {
  const [metrics, awards] = await Promise.all([
    playerStats(userId),
    db()
      .from("game_achievements")
      .select("code,earned_at")
      .eq("user_id", userId)
      .order("earned_at"),
  ]);
  if (awards.error) throw new Error("player progress lookup failed");
  return {
    metrics,
    awards: awards.data as { code: string; earned_at: string }[],
  };
}

export async function seasonProgress() {
  const seasons = await db()
    .from("game_seasons")
    .select("id,name,starts_on,ends_on,metrics")
    .order("starts_on", { ascending: false })
    .limit(6);
  if (seasons.error)
    throw new Error(`seasons lookup: ${seasons.error.message}`);
  if (!seasons.data.length) return [];
  return Promise.all(
    seasons.data.map(async (season) => {
      const ranks = await db().rpc("game_season_ranks", {
        p_season: season.id,
      });
      if (ranks.error)
        throw new Error(`season leaders: ${ranks.error.message}`);
      const rows = ranks.data as {
        user_id: string;
        place: number;
        metric: string;
        value: number;
      }[];
      const authors = await authorsOf([
        ...new Set(rows.map((row) => row.user_id)),
      ]);
      return {
        id: season.id as string,
        name: season.name as string,
        startsOn: season.starts_on as string,
        endsOn: season.ends_on as string,
        metrics: season.metrics as string[],
        ranks: rows.map((row) => ({
          ...row,
          name:
            authors.get(row.user_id)?.nick ??
            authors.get(row.user_id)?.name ??
            "Игрок",
        })),
      };
    }),
  );
}
