import "server-only";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireFlag, type FlagName } from "@/lib/flags";
import { safeReturnTo } from "@/lib/auth/session-policy";
import { SocialError } from "@/lib/social/errors";
import { getViewer, type Viewer } from "@/lib/social/viewer";

export const str = (v: FormDataEntryValue | null) =>
  typeof v === "string" ? v.trim() : "";
export const strs = (formData: FormData, name: string) =>
  formData
    .getAll(name)
    .filter((v): v is string => typeof v === "string" && v.length > 0);

/**
 * Runs a Social mutation as the current viewer (re-checked on every call: actions are reachable by
 * a direct POST) and always ends in a redirect with ?error=code or ?ok=key. `next` names the page
 * to open after a success when it is not the one the form was sent from.
 */
export async function run<T>(
  formData: FormData,
  fallback: string,
  okKey: string,
  fn: (viewer: Viewer) => Promise<T>,
  flag: FlagName = "ff_p1a",
  next?: (result: T) => string,
): Promise<never> {
  await requireFlag(flag);
  let to = safeReturnTo(str(formData.get("return_to")) || fallback);
  const viewer = await getViewer();
  if (!viewer.userId)
    redirect(`/api/auth/telegram/start?return_to=${encodeURIComponent(to)}`);
  let error: string | null = null;
  try {
    const result = await fn(viewer);
    if (next) to = next(result);
  } catch (e) {
    if (!(e instanceof SocialError)) throw e;
    error = e.code;
  }
  const url = new URL(to, "http://x");
  url.searchParams.delete("error");
  url.searchParams.delete("ok");
  url.searchParams.set(error ? "error" : "ok", error ?? okKey);
  redirect(url.pathname + url.search + url.hash);
}

/** A mark (a like) answers in place: the page is drawn anew and the reader stays where they were. */
export async function runInPlace(
  formData: FormData,
  fallback: string,
  fn: (viewer: Viewer) => Promise<unknown>,
  flag: FlagName = "ff_p1a",
) {
  await requireFlag(flag);
  const back = safeReturnTo(str(formData.get("return_to")) || fallback);
  const viewer = await getViewer();
  if (!viewer.userId) redirect(`/login?return_to=${encodeURIComponent(back)}`);
  try {
    await fn(viewer);
  } catch (e) {
    if (!(e instanceof SocialError)) throw e;
    const url = new URL(back, "http://x");
    url.searchParams.set("error", e.code);
    redirect(url.pathname + url.search);
  }
  refresh();
}
