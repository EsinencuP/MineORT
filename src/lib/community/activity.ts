import "server-only";
import { orderedMetrics } from "./metrics";
import { db } from "@/lib/supabase-admin";

/** Everything the game has counted for a player. */
export async function playerTotals(userId: string) {
  const { data, error } = await db().rpc("game_totals", { p_user: userId });
  if (error) throw new Error(`game_totals: ${error.message}`);
  return data as { metric: string; value: number }[];
}

/** Statistics of a player in the order of the list, ready to be shown. */
export const playerStats = async (userId: string) =>
  orderedMetrics(await playerTotals(userId));

/** Numbers for the cabinet; null where there is nothing yet. */
export async function dashboardStats(userId: string) {
  const [stats, identity, events, awards] = await Promise.all([
    playerStats(userId),
    db()
      .from("minecraft_identities")
      .select("last_seen_at")
      .eq("user_id", userId)
      .eq("binding_status", "confirmed")
      .maybeSingle(),
    db()
      .from("event_attendees")
      .select("event_id, events!inner(starts_at, cancelled_at)", {
        count: "exact",
        head: true,
      })
      .eq("user_id", userId)
      .is("events.cancelled_at", null)
      .lt("events.starts_at", new Date().toISOString()),
    db()
      .from("game_achievements")
      .select("code", { count: "exact", head: true })
      .eq("user_id", userId),
  ]);
  const failed = identity.error ?? events.error ?? awards.error;
  if (failed) throw new Error(`dashboard statistics: ${failed.message}`);
  const seen = identity.data?.last_seen_at as string | null | undefined;
  return {
    playTime: stats.find((s) => s.metric === "play_seconds")?.text ?? null,
    lastLogin: seen
      ? new Intl.DateTimeFormat("ru-RU", {
          day: "numeric",
          month: "short",
          timeZone: "Europe/Chisinau",
        }).format(new Date(seen))
      : null,
    events: events.count ? String(events.count) : null,
    achievements: awards.count ? String(awards.count) : null,
  };
}
