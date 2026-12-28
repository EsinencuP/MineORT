import "server-only";
import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/supabase-admin";

/** Vercel Cron and Supabase Cron both send the shared secret as a bearer token. */
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export type JobResult = {
  ok: boolean;
  details: Record<string, unknown>;
  errors: Record<string, string>;
};

/**
 * Runs the steps of a job side by side. One broken step must not stop the others; the outcome is
 * written to job_runs, where the health check looks for it.
 */
export async function runJob(
  job: string,
  steps: Record<string, () => Promise<unknown>>,
): Promise<JobResult> {
  const details: Record<string, unknown> = {};
  const errors: Record<string, string> = {};
  await Promise.all(
    Object.entries(steps).map(async ([name, work]) => {
      try {
        details[name] = (await work()) ?? null;
      } catch (e) {
        errors[name] = e instanceof Error ? e.message : String(e);
        console.error(`[job ${job}] ${name} failed:`, errors[name]);
      }
    }),
  );
  const failed = Object.entries(errors).map(([k, v]) => `${k}: ${v}`);
  const { error } = await db().rpc("record_job_run", {
    p_job: job,
    p_error: failed.length ? failed.join("; ") : null,
    p_details: details,
  });
  if (error) {
    console.error(`[job ${job}] not recorded:`, error.message);
    errors.record = error.message;
  }
  return { ok: Object.keys(errors).length === 0, details, errors };
}
