import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/supabase-admin";
import { withinRateLimit } from "@/lib/auth/store";
import type { Reply } from "./bot-text";

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
export const botUsername = () => {
  const name = process.env.TELEGRAM_BOT_USERNAME?.replace(/^@/, "");
  return name && /^[A-Za-z0-9_]{5,32}$/.test(name) ? name : null;
};

export function botWebhookAllowed(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const presented = request.headers.get("x-telegram-bot-api-secret-token");
  if (!secret || secret.length < 24 || !presented) return false;
  const expected = Buffer.from(secret);
  const candidate = Buffer.from(presented);
  return (
    expected.length === candidate.length && timingSafeEqual(expected, candidate)
  );
}

export async function botStatus(userId: string) {
  const { data, error } = await db()
    .from("telegram_bot_links")
    .select("status")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`bot status: ${error.message}`);
  return data?.status as "pending" | "connected" | "blocked" | undefined;
}

export async function beginBotLink(userId: string) {
  const name = botUsername();
  if (
    !name ||
    !process.env.TELEGRAM_BOT_TOKEN ||
    !process.env.TELEGRAM_WEBHOOK_SECRET
  )
    return null;
  const code = randomBytes(24).toString("base64url");
  const { error } = await db()
    .from("telegram_bot_links")
    .upsert({
      user_id: userId,
      chat_id: null,
      status: "pending",
      code_hash: hash(code),
      code_source: "site",
      code_expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    });
  if (error) throw new Error(`bot link request: ${error.message}`);
  return `https://t.me/${name}?start=link_${code}`;
}

export async function beginGameBotLink(chatId: number) {
  if (!(await withinRateLimit(`community:telegram-code:${chatId}`, 3600, 5)))
    return null;
  const { data, error } = await db()
    .from("telegram_identities")
    .select("user_id, users!inner(account_status)")
    .eq("telegram_id", chatId)
    .eq("users.account_status", "active")
    .maybeSingle();
  if (error) throw new Error(`bot game link identity: ${error.message}`);
  if (!data) return null;
  const code = randomBytes(5).toString("hex").toUpperCase();
  const result = await db()
    .from("telegram_bot_links")
    .upsert(
      {
        user_id: data.user_id,
        code_hash: hash(code),
        code_source: "minecraft",
        code_expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
      },
      { defaultToNull: false },
    );
  if (result.error) throw new Error(`bot game link: ${result.error.message}`);
  return code;
}

export async function confirmGameBotLink(userId: string, code: string) {
  if (
    !/^[A-F0-9]{10}$/i.test(code) ||
    !(await withinRateLimit(`community:game-bot-code:${userId}`, 300, 10))
  )
    return false;
  const { data, error } = await db().rpc("confirm_game_bot", {
    p_user: userId,
    p_hash: hash(code.toUpperCase()),
  });
  if (error) throw new Error(`bot game link confirmation: ${error.message}`);
  return data === true;
}

export async function confirmBotLink(chatId: number, code: string) {
  const { data, error } = await db().rpc("confirm_community_bot", {
    p_chat: chatId,
    p_hash: hash(code),
  });
  if (error) throw new Error(`bot link confirmation: ${error.message}`);
  return data === true;
}

/** Connects the chat of a person whose Telegram the site already knows from the sign-in. */
export async function connectBot(userId: string, chatId: number) {
  const { error } = await db().from("telegram_bot_links").upsert({
    user_id: userId,
    chat_id: chatId,
    status: "connected",
    code_hash: null,
    code_expires_at: null,
    code_source: null,
  });
  if (error) throw new Error(`bot connect: ${error.message}`);
}

export async function unlinkBot(userId: string) {
  const { error } = await db()
    .from("telegram_bot_links")
    .delete()
    .eq("user_id", userId);
  if (error) throw new Error(`bot unlink: ${error.message}`);
}

export async function blockBot(chatId: number) {
  const { error } = await db()
    .from("telegram_bot_links")
    .update({ status: "blocked" })
    .eq("chat_id", chatId)
    .eq("status", "connected");
  if (error) throw new Error(`bot blocked: ${error.message}`);
}

export async function linkedBotChat(userId: string) {
  const { data, error } = await db()
    .from("telegram_bot_links")
    .select("chat_id, users!inner(account_status)")
    .eq("user_id", userId)
    .eq("status", "connected")
    .eq("users.account_status", "active")
    .maybeSingle();
  if (error) throw new Error(`bot delivery lookup: ${error.message}`);
  return data?.chat_id as number | undefined;
}

/** So long after the last words plain text still goes to the common chat. */
const CHAT_MODE_MS = 30 * 60_000;

/** Begins or ends writing to the common chat with plain text. False when the bot is not connected. */
export async function setBotChat(userId: string, on: boolean) {
  const { data, error } = await db()
    .from("telegram_bot_links")
    .update({
      chat_until: on ? new Date(Date.now() + CHAT_MODE_MS).toISOString() : null,
    })
    .eq("user_id", userId)
    .eq("status", "connected")
    .select("user_id");
  if (error) throw new Error(`bot chat: ${error.message}`);
  return data.length > 0;
}

export async function inBotChat(userId: string) {
  const { data, error } = await db()
    .from("telegram_bot_links")
    .select("user_id")
    .eq("user_id", userId)
    .eq("status", "connected")
    .gt("chat_until", new Date().toISOString())
    .maybeSingle();
  if (error) throw new Error(`bot chat lookup: ${error.message}`);
  return data !== null;
}

export async function telegramCall(
  method:
    | "sendMessage"
    | "editMessageText"
    | "answerCallbackQuery"
    | "setMessageReaction",
  body: Record<string, unknown>,
) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is missing");
  const response = await fetch(
    `https://api.telegram.org/bot${token}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    },
  ).catch(() => null);
  if (!response) return { ok: false, status: 503, retryAfter: 0 };
  const result = (await response.json().catch(() => null)) as {
    ok?: boolean;
    result?: { message_id?: number };
    parameters?: { retry_after?: number };
  } | null;
  return {
    ok: response.ok && result?.ok === true,
    status: response.status,
    retryAfter: result?.parameters?.retry_after ?? 0,
    messageId: result?.result?.message_id,
  };
}

const formatted = ({ text, keys }: Reply) => ({
  text,
  parse_mode: "HTML",
  link_preview_options: { is_disabled: true },
  reply_markup: keys && { inline_keyboard: keys },
});

/** Text with the marks of bot-text.ts. A message of a chat is replaced when its id is given. */
export const botReply = (
  chatId: number | string,
  reply: Reply,
  replace?: number,
) =>
  telegramCall(replace ? "editMessageText" : "sendMessage", {
    chat_id: chatId,
    ...(replace ? { message_id: replace } : {}),
    ...formatted(reply),
  });

/** Plain text, for words written by players: nothing in it is a mark. */
export async function botMessage(
  chatId: number,
  text: string,
  replyMarkup?: Record<string, unknown>,
) {
  return telegramCall("sendMessage", {
    chat_id: chatId,
    text,
    link_preview_options: { is_disabled: true },
    protect_content: true,
    reply_markup: replyMarkup,
  });
}
