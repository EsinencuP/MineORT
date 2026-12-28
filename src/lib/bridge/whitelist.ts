import "server-only";
import { db } from "@/lib/supabase-admin";

/** Honest status for the dashboard: ready only when the server confirmed it. */
export async function getWhitelistState(userId: string) {
  const { data, error } = await db()
    .from("whitelist_entries")
    .select("desired, applied_state, applied_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`whitelist_entries select: ${error.message}`);
  return data as {
    desired: string;
    applied_state: string;
    applied_at: string | null;
  } | null;
}

export type ReconcileResult = {
  drift_unknown?: number;
  drift?: number;
  queued?: number;
  /** The list came back empty although players had been confirmed: nothing was changed. */
  suspicious?: boolean;
};

/** Compares what the server really has with the site (protocol section 5); see bridge_reconcile. */
export async function reconcile(
  serverId: string,
  entries: { nickname: string; uuid: string | null }[],
): Promise<ReconcileResult> {
  const { data, error } = await db().rpc("bridge_reconcile", {
    p_server: serverId,
    p_entries: entries,
  });
  if (error) throw new Error(`bridge_reconcile: ${error.message}`);
  return data as ReconcileResult;
}
