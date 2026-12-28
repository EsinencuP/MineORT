import "server-only";
import { botMessage } from "@/lib/community/bot";
import { db } from "@/lib/supabase-admin";
import { findProblems, readHealth } from "./health";

/** OPS_ALERT_CHAT_ID (a group or a person), otherwise every administrator who linked the bot. */
async function recipients(): Promise<number[]> {
  const configured = Number(process.env.OPS_ALERT_CHAT_ID);
  if (Number.isSafeInteger(configured) && configured !== 0) return [configured];
  const { data, error } = await db()
    .from("telegram_bot_links")
    .select("chat_id, users!inner(site_role, account_status)")
    .eq("status", "connected")
    .eq("users.site_role", "admin")
    .eq("users.account_status", "active");
  if (error) throw new Error(`alert recipients: ${error.message}`);
  return (data ?? [])
    .map((r) => r.chat_id as number | null)
    .filter((id): id is number => id !== null);
}

/** True when at least one administrator got the message. */
export async function sendOpsMessage(text: string): Promise<boolean> {
  if (!process.env.TELEGRAM_BOT_TOKEN) return false;
  const chats = await recipients();
  const results = await Promise.all(
    chats.map((chat) => botMessage(chat, text)),
  );
  return results.some((r) => r.ok);
}

/** Compares the current problems with the ones already reported and sends only what changed. */
export async function watchHealth() {
  const problems = findProblems(await readHealth());
  const { data, error } = await db()
    .from("ops_alerts")
    .select("key")
    .eq("active", true);
  if (error) throw new Error(`alerts: ${error.message}`);
  const current = new Map(problems.map((p) => [p.key, p.text]));
  const keys = new Set([
    ...current.keys(),
    ...(data ?? []).map((r) => r.key as string),
  ]);
  const raised: string[] = [];
  const cleared: string[] = [];
  for (const key of keys) {
    const { data: change, error: claimError } = await db().rpc(
      "claim_ops_alert",
      { p_key: key, p_active: current.has(key) },
    );
    if (claimError) throw new Error(`alert claim: ${claimError.message}`);
    if (change === "raise") raised.push(key);
    if (change === "clear") cleared.push(key);
  }
  if (raised.length || cleared.length) {
    const lines = [
      ...raised.map((key) => `⚠️ ${current.get(key)}`),
      ...cleared.map((key) => `✅ Восстановлено: ${key}`),
    ];
    const sent = await sendOpsMessage(`MineOrt\n${lines.join("\n")}`);
    // Not delivered: let the next run try again instead of keeping quiet for 12 hours.
    if (!sent && raised.length) {
      const { error: resetError } = await db()
        .from("ops_alerts")
        .update({ last_sent_at: new Date(0).toISOString() })
        .in("key", raised);
      if (resetError) throw new Error(`alert reset: ${resetError.message}`);
    }
  }
  return {
    problems: problems.length,
    raised: raised.length,
    cleared: cleared.length,
  };
}
