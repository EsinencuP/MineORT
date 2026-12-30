import "server-only";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { messageFor } from "@/lib/access/messages";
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

async function attempt<T>(
  formData: FormData,
  fallback: string,
  fn: (viewer: Viewer) => Promise<T>,
  flag: FlagName,
) {
  await requireFlag(flag);
  const back = safeReturnTo(str(formData.get("return_to")) || fallback);
  const viewer = await getViewer();
  if (!viewer.userId)
    redirect(`/api/auth/telegram/start?return_to=${encodeURIComponent(back)}`);
  try {
    return { back, result: await fn(viewer) };
  } catch (e) {
    if (!(e instanceof SocialError)) throw e;
    return { back, error: e.code };
  }
}

/** Opens a page with the answer in its address. */
export function answerAt(
  to: string,
  answer: { ok?: string; error?: string },
): never {
  const url = new URL(to, "http://x");
  for (const key of ["ok", "error"] as const) {
    url.searchParams.delete(key);
    if (answer[key]) url.searchParams.set(key, answer[key]);
  }
  // the same address with an #anchor would only scroll and keep showing the old page
  refresh();
  redirect(url.pathname + url.search + url.hash);
}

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
  const done = await attempt(formData, fallback, fn, flag);
  if (done.error !== undefined) answerAt(done.back, { error: done.error });
  answerAt(next ? next(done.result) : done.back, { ok: okKey });
}

/** The same for a `KeepForm`: a refusal comes back as words, and what was typed is not lost. */
export async function runForm<T>(
  ...[formData, fallback, okKey, fn, flag = "ff_p1a", next]: Parameters<
    typeof run<T>
  >
): Promise<string> {
  const done = await attempt(formData, fallback, fn, flag);
  if (done.error !== undefined) return messageFor(done.error)!;
  answerAt(next ? next(done.result) : done.back, { ok: okKey });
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
