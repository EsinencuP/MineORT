"use server";

import { redirect } from "next/navigation";
import { AccessError } from "@/lib/access/store";
import { writeAudit } from "@/lib/audit";
import { messageFor } from "@/lib/access/messages";
import { isStepUpFresh } from "@/lib/admin/store";
import { requireStaff, requireStepUp } from "@/lib/auth/guards";
import {
  createServer,
  issueKey,
  pauseServer,
  resendWhitelist,
  resolveDrift,
  retryAction,
  revokeKey,
} from "@/lib/bridge/admin";
import { publicKeyBase64, sigKid } from "@/lib/bridge/crypto";
import { replayFailures } from "@/lib/bridge/intake";

const PATH = "/admin/bridge";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: FormDataEntryValue | null) =>
  typeof v === "string" ? v.trim() : "";

/** Every change here needs a fresh code: these settings decide who controls the game server. */
async function run(
  ok: string,
  work: (actorId: string) => Promise<unknown>,
): Promise<never> {
  const user = await requireStepUp(PATH);
  let error: string | null = null;
  try {
    await work(user.userId);
  } catch (e) {
    if (!(e instanceof AccessError)) throw e;
    error = e.code;
  }
  redirect(error ? `${PATH}?error=${error}` : `${PATH}?ok=${ok}`);
}

function id(formData: FormData, name: string) {
  const value = str(formData.get(name));
  if (!UUID.test(value)) redirect(`${PATH}?error=bad_input`);
  return value;
}

export async function createServerAction(formData: FormData) {
  return run("created", (actor) =>
    createServer(actor, str(formData.get("name"))),
  );
}

export type IssueKeyState = {
  error?: string;
  /** Shown once: what goes to the game server. */
  issued?: {
    serverId: string;
    keyId: string;
    secret: string;
    publicKey: string;
    sigKid: string;
  };
} | null;

/** Returns the secret to the form; it is never stored in clear text or put into an address. */
export async function issueKeyAction(
  _prev: IssueKeyState,
  formData: FormData,
): Promise<IssueKeyState> {
  const user = await requireStaff(["admin"]);
  // no redirect: it would lose the place on the page where the secret appears
  if (!isStepUpFresh(user.stepUpUntil))
    return { error: "Сначала подтвердите вход кодом: кнопка вверху страницы." };
  const serverId = id(formData, "server_id");
  const slot = str(formData.get("slot"));
  if (slot !== "A" && slot !== "B") return { error: "Выберите слот A или B." };
  try {
    const publicKey = publicKeyBase64(); // first: a key without it would be useless
    const key = await issueKey(user.userId, serverId, slot);
    return { issued: { serverId, ...key, publicKey, sigKid: sigKid() } };
  } catch (e) {
    if (e instanceof AccessError)
      return { error: messageFor(e.code) ?? undefined };
    throw e;
  }
}

export async function revokeKeyAction(formData: FormData) {
  return run("revoked", (actor) =>
    revokeKey(actor, str(formData.get("key_id"))),
  );
}

export async function pauseServerAction(formData: FormData) {
  const server = id(formData, "server_id");
  const paused = str(formData.get("paused")) === "1";
  return run(paused ? "paused" : "resumed", (actor) =>
    pauseServer(actor, server, paused, str(formData.get("reason")) || null),
  );
}

export async function resendWhitelistAction(formData: FormData) {
  const server = id(formData, "server_id");
  return run("resent", (actor) => resendWhitelist(actor, server));
}

export async function retryActionAction(formData: FormData) {
  const action = id(formData, "action_id");
  return run("retried", (actor) => retryAction(actor, action));
}

export async function replayFailuresAction() {
  return run("replayed", async (actor) => {
    const count = await replayFailures();
    await writeAudit(actor, "bridge.events_replayed", { count });
  });
}

export async function resolveDriftAction(formData: FormData) {
  const drift = id(formData, "drift_id");
  const decision = str(formData.get("decision"));
  if (decision !== "remove" && decision !== "ignore")
    redirect(`${PATH}?error=bad_decision`);
  return run(decision, (actor) => resolveDrift(actor, drift, decision));
}
