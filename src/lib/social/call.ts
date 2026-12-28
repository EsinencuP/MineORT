import "server-only";
import { db } from "@/lib/supabase-admin";
import { SocialError } from "./errors";

/** Runs a database function. It raises the code of the message to show; anything else is a real fault. */
export async function call(name: string, args: Record<string, unknown>) {
  const { data, error } = await db().rpc(name, args);
  if (error?.code === "P0001") throw new SocialError(error.message);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
}
