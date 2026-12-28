import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { canonicalize } from "./jcs";
import { publicKeyBase64, signCanonical } from "./crypto";
import { buildActionPayload, leaseActions } from "./queue";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase-admin", () => ({ db: () => ({ rpc }) }));

// A key for tests only, made from a public text, so that no private key lies in the repository.
const seed = createHash("sha256")
  .update("mineort bridge test vectors")
  .digest();
const pkcs8 = Buffer.concat([
  Buffer.from("302e020100300506032b657004220420", "hex"),
  seed,
]);
vi.stubEnv("BRIDGE_ED25519_PRIVATE_KEY", pkcs8.toString("base64"));
vi.stubEnv("BRIDGE_SIG_KID", "k1");

const SERVER = "11111111-1111-4111-8111-111111111111";
const row = (
  n: number,
  type: string,
  args: object,
  expires: string | null,
) => ({
  id: `22222222-2222-4222-8222-${String(n).padStart(12, "0")}`,
  server_id: SERVER,
  type,
  args: args as Record<string, unknown>,
  issued_at: "2026-12-28T10:00:00+00:00", // as PostgREST returns it
  expires_at: expires,
});
const rows = {
  add: row(
    1,
    "whitelist.add",
    { nickname: "Steve_01" },
    "2026-12-29T10:00:00+00:00",
  ),
  remove: row(
    2,
    "whitelist.remove",
    { nickname: "Steve_01", reason: "banned" },
    null,
  ),
  kick: row(
    3,
    "player.kick",
    { reason: "suspended", nickname: "Alex" },
    "2026-12-28T10:10:00+00:00",
  ),
  tooLong: row(
    4,
    "whitelist.add",
    { nickname: "Steve_01" },
    "2026-12-30T10:00:00+00:00",
  ),
  removeWithExpiry: row(
    5,
    "whitelist.remove",
    { nickname: "Steve_01" },
    "2026-12-29T10:00:00+00:00",
  ),
  foreign: {
    ...row(
      6,
      "whitelist.add",
      { nickname: "Steve_01" },
      "2026-12-29T10:00:00+00:00",
    ),
    server_id: "33333333-3333-4333-8333-333333333333",
  },
  unknownType: row(7, "op.give", { nickname: "Steve_01" }, null),
  badNickname: row(
    8,
    "whitelist.add",
    { nickname: "Стив; op me" },
    "2026-12-29T10:00:00+00:00",
  ),
};

describe("commands for the game server", () => {
  beforeEach(() => rpc.mockReset());

  // The plugin's tests read this file: both sides must agree on every byte. After an intended
  // change of the format run `npx vitest run src/lib/bridge/queue.test.ts -u`.
  it("signs exactly the text the plugin checks", async () => {
    const actions = Object.fromEntries(
      Object.entries(rows).map(([name, r]) => {
        const signed_payload = canonicalize(buildActionPayload(r));
        return [
          name,
          {
            action_id: r.id,
            signed_payload,
            signature: signCanonical(signed_payload),
            sig_kid: "k1",
            attempt: 1,
          },
        ];
      }),
    );
    const file = { server_id: SERVER, public_key: publicKeyBase64(), actions };
    await expect(JSON.stringify(file, null, 2) + "\n").toMatchFileSnapshot(
      "../../../plugin/src/test/resources/action-vectors.json",
    );
  });

  it("signs a command at the first fetch and keeps the signature", async () => {
    const lease = {
      ...rows.add,
      signed_payload: null,
      signature: null,
      sig_kid: null,
      attempt: 1,
      lease_until: "x",
    };
    rpc.mockResolvedValueOnce({ data: [lease], error: null });
    rpc.mockResolvedValueOnce({ error: null });
    const [action] = await leaseActions(SERVER, 5);
    expect(rpc).toHaveBeenLastCalledWith("store_action_signature", {
      p_action: rows.add.id,
      p_payload: action.signed_payload,
      p_signature: action.signature,
      p_kid: "k1",
    });
    expect(action).toMatchObject({
      action_id: rows.add.id,
      issued_at: "2026-12-28T10:00:00Z",
      expires_at: "2026-12-29T10:00:00Z",
    });

    // the next fetch returns the stored bytes, even after the signing key has changed
    const stored = {
      ...lease,
      attempt: 2,
      signed_payload: "old text",
      signature: "old",
      sig_kid: "k0",
    };
    rpc.mockReset().mockResolvedValueOnce({ data: [stored], error: null });
    const [again] = await leaseActions(SERVER, 5);
    expect(again).toMatchObject({
      signed_payload: "old text",
      signature: "old",
      sig_kid: "k0",
      attempt: 2,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("does not hand out a command whose signature could not be saved", async () => {
    const lease = {
      ...rows.add,
      signed_payload: null,
      signature: null,
      sig_kid: null,
      attempt: 1,
      lease_until: "x",
    };
    rpc.mockResolvedValueOnce({ data: [lease], error: null });
    rpc.mockResolvedValueOnce({ error: { message: "database is down" } });
    await expect(leaseActions(SERVER, 5)).rejects.toThrow("database is down");
  });
});
