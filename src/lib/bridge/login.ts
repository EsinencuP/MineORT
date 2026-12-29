import "server-only";
import { createHash, randomInt, randomUUID } from "node:crypto";
import { AccessError, rpc, type AccessErrorCode } from "@/lib/access/store";
import { db } from "@/lib/supabase-admin";

export type OnlinePlayer = { uuid: string; nickname: string; code: boolean };
export type LoginState = "confirmed" | "unconfirmed" | "mismatch" | "unknown";
export type LoginAnswer = {
  uuid: string;
  state: LoginState;
  code?: string;
  expires_at?: string;
};

/**
 * Tells the game server who has confirmed the nickname, and creates a code for those who ask for
 * one. The code is shown only in the game; the database keeps its hash.
 */
export async function loginStates(
  serverId: string,
  players: OnlinePlayer[],
): Promise<LoginAnswer[]> {
  const { data, error } = await db().rpc("bridge_login_states", {
    p_players: players.map(({ uuid, nickname }) => ({ uuid, nickname })),
  });
  if (error) throw new Error(`bridge_login_states: ${error.message}`);
  const wanted = new Set(players.filter((p) => p.code).map((p) => p.uuid));
  return Promise.all(
    (
      data as {
        out_uuid: string;
        out_identity: string | null;
        out_state: LoginState;
      }[]
    ).map(async (r) => {
      const answer: LoginAnswer = { uuid: r.out_uuid, state: r.out_state };
      if (r.out_state !== "unconfirmed" || !wanted.has(r.out_uuid))
        return answer;
      const id = randomUUID();
      const code = String(randomInt(1_000_000)).padStart(6, "0");
      const issued = await db().rpc("bridge_issue_login_code", {
        p_id: id,
        p_server: serverId,
        p_identity: r.out_identity,
        p_uuid: r.out_uuid,
        p_code_hash: createHash("sha256").update(`${id}:${code}`).digest("hex"),
      });
      if (issued.error)
        throw new Error(`bridge_issue_login_code: ${issued.error.message}`);
      return { ...answer, code, expires_at: issued.data as string };
    }),
  );
}

/** The player types the code from the game in the cabinet. */
export async function confirmGameLogin(userId: string, code: string) {
  const result = await rpc<"ok" | AccessErrorCode>("confirm_game_login", {
    p_user: userId,
    p_code: code.replace(/\D/g, ""),
  });
  if (result !== "ok") throw new AccessError(result);
}

/** The site forgets which game player this is; the next login asks for a code again. */
export const unlinkGame = (userId: string) =>
  rpc<void>("unlink_game", { p_user: userId });

/** True while a code is waiting to be entered: the player has reached the server. */
export async function hasOpenLoginCode(identityId: string) {
  const { data, error } = await db()
    .from("game_login_codes")
    .select("id")
    .eq("identity_id", identityId)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .limit(1);
  if (error) throw new Error(`game_login_codes: ${error.message}`);
  return data.length > 0;
}
