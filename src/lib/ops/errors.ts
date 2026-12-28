import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/supabase-admin";
import { sendOpsMessage } from "./alerts";

/** Removes what could identify a person or a secret, so equal errors also look equal. */
export function cleanMessage(message: string): string {
  return message
    .replace(/\s+/g, " ")
    .replace(/https?:\/\/\S+/gi, "<url>")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "<email>")
    .replace(
      /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,
      "<id>",
    )
    .replace(/"[^"]*"|'[^']*'|«[^»]*»/g, "<value>")
    .replace(/[A-Za-z0-9_-]{24,}/g, "<token>")
    .replace(/\d+/g, "<n>")
    .trim()
    .slice(0, 300);
}

/** Groups a server error in app_errors and tells the administrators about a new kind of error. */
export async function reportServerError(
  error: unknown,
  routePath: string,
): Promise<void> {
  try {
    const name = error instanceof Error ? error.name : "Error";
    const raw = error instanceof Error ? error.message : String(error);
    const digest =
      typeof error === "object" && error !== null && "digest" in error
        ? String(error.digest)
        : null;
    const message = `${name}: ${cleanMessage(raw)}`;
    const fingerprint = createHash("sha256")
      .update(`${routePath}\n${message}`)
      .digest("hex")
      .slice(0, 32);
    const { data: isNew, error: dbError } = await db().rpc("record_app_error", {
      p_fingerprint: fingerprint,
      p_message: message,
      p_route: routePath,
      p_digest: digest,
    });
    if (dbError) throw new Error(dbError.message);
    if (isNew === true)
      await sendOpsMessage(`MineOrt: ошибка сайта\n${routePath}\n${message}`);
  } catch (e) {
    // Reporting must never cause an error of its own; the original one is in the platform log.
    console.error(
      "[errors] not recorded:",
      e instanceof Error ? e.message : String(e),
    );
  }
}

export type AppErrorRow = {
  fingerprint: string;
  message: string;
  route: string;
  digest: string | null;
  count: number;
  last_seen_at: string;
};

export async function listAppErrors(limit = 30): Promise<AppErrorRow[]> {
  const { data, error } = await db()
    .from("app_errors")
    .select("fingerprint, message, route, digest, count, last_seen_at")
    .order("last_seen_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`app_errors: ${error.message}`);
  return data as AppErrorRow[];
}
