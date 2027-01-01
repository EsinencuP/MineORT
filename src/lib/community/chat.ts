import "server-only";
import { after } from "next/server";
import { isEnabled } from "@/lib/flags";
import { broadcast } from "@/lib/map/realtime";
import { safely } from "@/lib/safe";
import { authorsOf } from "@/lib/social/authors";
import { SocialError } from "@/lib/social/errors";
import { EVENT_ID } from "@/lib/social/events";
import type { Viewer } from "@/lib/social/viewer";
import { db } from "@/lib/supabase-admin";
import { gameLook } from "./achievements";
import {
  CHAT_PAGE,
  CHAT_TOPIC,
  chatLine,
  type ChatMessage,
  type ChatSource,
} from "./chat-rules";

/** The chat is a part of the messages between players and is switched together with them. */
export const chatEnabled = () => isEnabled("ff_community_sms");
export const canReadChat = (v: Viewer) =>
  v.cls === "member" || v.cls === "staff";

const COLUMNS = "id, user_id, source, body, created_at";
/** The game does not show words again, so it is trusted with more of them. */
const PER_MINUTE: Record<ChatSource, number> = {
  game: 40,
  site: 15,
  telegram: 15,
};
/** While people talk, the game asks for news more often. The free plan of Vercel counts requests. */
const LIVELY_MS = 3 * 60_000;
const LIVELY_INTERVAL_MS = 2_000;
const QUIET_INTERVAL_MS = 8_000;
/** Somebody who enters an empty server is not told what was said an hour ago. */
const GAME_REMEMBERS_MS = 10 * 60_000;
const GAME_PORTION = 20;

type Row = {
  id: number;
  user_id: string;
  source: ChatSource;
  body: string;
  created_at: string;
};

async function dress(rows: Row[]): Promise<ChatMessage[]> {
  const authors = await authorsOf([...new Set(rows.map((r) => r.user_id))]);
  return rows.map((r) => {
    const author = authors.get(r.user_id);
    return {
      id: r.id,
      name: author?.name ?? "Игрок",
      look: author?.look ?? null,
      source: r.source,
      text: r.body,
      at: r.created_at,
    };
  });
}

/** Everybody who has the chat open hears it at once; the others see it when they open it. */
function tell(event: "said" | "gone", payload: unknown) {
  after(() =>
    safely(
      "chat broadcast",
      () => broadcast([{ topic: CHAT_TOPIC, event, payload }]),
      undefined,
    ),
  );
}

/** Says something in the chat. The database checks who may. The same operation twice is one message. */
export async function say(
  userId: string,
  source: ChatSource,
  text: unknown,
  operation: unknown,
): Promise<ChatMessage> {
  const body = chatLine(text);
  if (!body || typeof operation !== "string" || !EVENT_ID.test(operation))
    throw new SocialError("chat_invalid");
  const { data, error } = await db()
    .rpc("chat_say", {
      p_user: userId,
      p_body: body,
      p_source: source,
      p_operation: operation,
      p_per_minute: PER_MINUTE[source],
    })
    .single();
  if (error?.code === "P0001") throw new SocialError(error.message);
  if (error) throw new Error(`chat say: ${error.message}`);
  const row = data as Row & { fresh: boolean };
  const [message] = await dress([row]);
  if (row.fresh) tell("said", message);
  return message;
}

/** The newest messages in their order: all, after one of them or before one of them. */
export async function readChat(
  { newer, older }: { newer?: number; older?: number } = {},
  limit = CHAT_PAGE,
): Promise<ChatMessage[]> {
  let query = db().from("chat_messages").select(COLUMNS).is("removed_at", null);
  if (newer !== undefined) query = query.gt("id", newer);
  if (older !== undefined) query = query.lt("id", older);
  const { data, error } = await query
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`chat read: ${error.message}`);
  return dress((data as Row[]).reverse());
}

/** The author or the staff takes a message away. */
export async function removeChatMessage(viewer: Viewer, id: number) {
  let query = db()
    .from("chat_messages")
    .update({ removed_at: new Date().toISOString(), removed_by: viewer.userId })
    .eq("id", id)
    .is("removed_at", null);
  if (!viewer.canModerate) query = query.eq("user_id", viewer.userId);
  const { data, error } = await query.select("id");
  if (error) throw new Error(`chat remove: ${error.message}`);
  if (!data.length) throw new SocialError("chat_not_found");
  tell("gone", { id });
}

/**
 * What was written outside the game since the server has asked last. `last` is the newest message of
 * all, so the server never asks about the same ones again.
 * @param seen null right after the start of the server: it begins with the next message
 */
export async function chatForGame(seen: number | null) {
  const newest = await db()
    .from("chat_messages")
    .select("id, created_at")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (newest.error) throw new Error(`chat newest: ${newest.error.message}`);
  const last = (newest.data?.id as number | undefined) ?? 0;
  const lively =
    !!newest.data &&
    Date.now() - Date.parse(newest.data.created_at as string) < LIVELY_MS;
  const answer = {
    last,
    interval_ms: lively ? LIVELY_INTERVAL_MS : QUIET_INTERVAL_MS,
  };
  if (seen === null || seen >= last) return { ...answer, messages: [] };
  const { data, error } = await db()
    .from("chat_messages")
    .select(COLUMNS)
    .gt("id", seen)
    .lte("id", last)
    .neq("source", "game")
    .is("removed_at", null)
    .gt("created_at", new Date(Date.now() - GAME_REMEMBERS_MS).toISOString())
    .order("id", { ascending: false })
    .limit(GAME_PORTION);
  if (error) throw new Error(`chat for the game: ${error.message}`);
  const messages = await dress((data as Row[]).reverse());
  return {
    ...answer,
    messages: messages.map((m) => ({
      from: m.name,
      look: m.look && gameLook(m.look),
      source: m.source,
      text: m.text,
    })),
  };
}
