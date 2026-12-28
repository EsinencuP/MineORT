import "server-only";
import { db } from "@/lib/supabase-admin";
import { canonicalize } from "./jcs";
import { signCanonical, sigKid } from "./crypto";

const iso = (value: string) =>
  new Date(value).toISOString().replace(/\.\d{3}Z$/, "Z");

/** What the Bridge verifies: Ed25519 over this exact object, canonical JSON (JCS). */
export function buildActionPayload(p: {
  id: string;
  server_id: string;
  type: string;
  args: Record<string, unknown>;
  issued_at: string;
  expires_at: string | null;
}) {
  return {
    action_id: p.id,
    server_id: p.server_id,
    type: p.type,
    args: p.args,
    issued_at: iso(p.issued_at),
    expires_at: p.expires_at ? iso(p.expires_at) : null,
  };
}

type LeasedRow = Parameters<typeof buildActionPayload>[0] & {
  signed_payload: string | null;
  signature: string | null;
  sig_kid: string | null;
  attempt: number;
  lease_until: string;
};

/**
 * Commands are created by the database together with the decision (sync_player_access and
 * queue_access_revocation). The first fetch signs them, and the signed bytes are kept, so a
 * repeated fetch hands out exactly the same text.
 */
async function signed(row: LeasedRow) {
  if (row.signed_payload && row.signature && row.sig_kid)
    return {
      signed_payload: row.signed_payload,
      signature: row.signature,
      sig_kid: row.sig_kid,
    };
  const payload = canonicalize(buildActionPayload(row));
  const out = {
    signed_payload: payload,
    signature: signCanonical(payload),
    sig_kid: sigKid(),
  };
  const { error } = await db().rpc("store_action_signature", {
    p_action: row.id,
    p_payload: out.signed_payload,
    p_signature: out.signature,
    p_kid: out.sig_kid,
  });
  // not handed out unsigned or unsaved: the lease runs out and the command comes back
  if (error) throw new Error(`store_action_signature: ${error.message}`);
  return out;
}

export async function leaseActions(serverId: string, max: number) {
  const { data, error } = await db().rpc("lease_actions", {
    p_server: serverId,
    p_max: max,
  });
  if (error) throw new Error(`lease_actions: ${error.message}`);
  return Promise.all(
    ((data ?? []) as LeasedRow[]).map(async (r) => ({
      action_id: r.id,
      server_id: r.server_id,
      type: r.type,
      args: r.args,
      issued_at: iso(r.issued_at),
      expires_at: r.expires_at ? iso(r.expires_at) : null,
      ...(await signed(r)),
      attempt: r.attempt,
      lease_until: r.lease_until,
    })),
  );
}

export async function recordResult(p: {
  serverId: string;
  actionId: string;
  attempt: number;
  status: string;
  retryable: boolean;
  errorCode: string | null;
  detail: string | null;
}): Promise<string> {
  const { data, error } = await db().rpc("record_action_result", {
    p_server: p.serverId,
    p_action: p.actionId,
    p_attempt: p.attempt,
    p_status: p.status,
    p_retryable: p.retryable,
    p_error: p.errorCode,
    p_detail: p.detail,
  });
  if (error) throw new Error(`record_action_result: ${error.message}`);
  return data as string;
}
