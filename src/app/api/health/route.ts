import { findProblems, readHealth } from "@/lib/ops/health";

export const dynamic = "force-dynamic";

const CACHE_MS = 10_000;
let cached: { at: number; status: "ok" | "degraded" | "down" } | undefined;

/**
 * For an outside monitor. 503 when the database is unreachable or a per-minute job has stopped:
 * then nothing inside the project can raise the alarm any more. Details are for administrators
 * only (/admin/system). The short cache keeps the public address from loading the database.
 */
export async function GET() {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    try {
      const problems = findProblems(await readHealth());
      cached = {
        at: Date.now(),
        status: problems.some((p) => p.critical)
          ? "down"
          : problems.length
            ? "degraded"
            : "ok",
      };
    } catch (e) {
      console.error("[health]", e instanceof Error ? e.message : String(e));
      cached = { at: Date.now(), status: "down" };
    }
  }
  return Response.json(
    { status: cached.status },
    {
      status: cached.status === "down" ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
