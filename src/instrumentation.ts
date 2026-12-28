import type { Instrumentation } from "next";
import { checkEnv } from "@/lib/env";

/** Runs once per server instance: says in the log what is missing instead of failing later. */
export function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  for (const problem of checkEnv().problems) console.warn(`[env] ${problem}`);
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  _request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { reportServerError } = await import("@/lib/ops/errors");
  // The route pattern, never the address: the address can carry codes and search words.
  await reportServerError(error, context.routePath);
};
