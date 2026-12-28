import "server-only";
import { writeAudit } from "@/lib/audit";

/**
 * Queue work that follows a decision already saved in the database (approval, ban, deletion).
 * The decision stands even when the queue cannot be reached, so a failure is not thrown. It is
 * logged, written to the audit log for the administrators and returned to the caller, who must not
 * tell a member of staff that everything went well.
 */
export async function followUp(
  actorId: string,
  userId: string,
  step: "grant" | "revoke" | "restore",
  work: () => Promise<unknown>,
): Promise<boolean> {
  try {
    await work();
    return true;
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    console.error(`[bridge queue] ${step} for ${userId} failed:`, reason);
    await writeAudit(actorId, "bridge.queue_failed", {
      user_id: userId,
      step,
      reason: reason.slice(0, 300),
    }).catch((auditError) =>
      console.error("[bridge queue] audit entry failed:", auditError),
    );
    return false;
  }
}
