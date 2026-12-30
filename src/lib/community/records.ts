import "server-only";
import type { Viewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";
import { NO_LOOK, type Look } from "./achievements";
import { looksOf } from "./looks";
import { COUNTERS, formatMetric } from "./metrics";
import { rankOf } from "./profile";

export type GameRecord = {
  metric: string;
  label: string;
  best: { nick: string; text: string; look: Look }[];
};

/** Three best players of every counter, out of those whose statistics this viewer may see. */
export async function listRecords(viewer: Viewer): Promise<GameRecord[]> {
  const { data, error } = await db().rpc("game_records", {
    p_rank: rankOf(viewer),
    p_top: 3,
  });
  if (error) throw new Error(`records: ${error.message}`);
  const rows = data as {
    metric: string;
    user_id: string;
    nickname: string;
    value: number;
  }[];
  const looks = await looksOf([...new Set(rows.map((r) => r.user_id))]);
  return Object.entries(COUNTERS).flatMap(([metric, label]) => {
    const best = rows
      .filter((r) => r.metric === metric)
      .map((r) => ({
        nick: r.nickname,
        text: formatMetric(metric, Number(r.value)),
        look: looks.get(r.user_id) ?? NO_LOOK,
      }));
    return best.length ? [{ metric, label, best }] : [];
  });
}
