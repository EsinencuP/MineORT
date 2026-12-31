import type { NameLook } from "./achievements";

// The common chat of the game, the site and Telegram: what the browser and the server both know.

/** As long as a line of the chat of Minecraft. */
export const CHAT_LIMIT = 256;
/** So many messages come at once. */
export const CHAT_PAGE = 60;
export const CHAT_TOPIC = "chat";

export type ChatSource = "game" | "site" | "telegram";
export type ChatMessage = {
  id: number;
  name: string;
  look: NameLook | null;
  source: ChatSource;
  text: string;
  at: string;
};

/**
 * One line of plain text, or null when nothing is left or it is too long. The sign § would colour the
 * words in the game, so it goes away together with line breaks and other signs that cannot be seen.
 */
export function chatLine(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const line = text
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069§]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return line && line.length <= CHAT_LIMIT ? line : null;
}

/** Old and new messages in their order, each once. */
export function mergeChat(old: ChatMessage[], more: ChatMessage[]) {
  if (!more.length) return old;
  const all = new Map([...old, ...more].map((m) => [m.id, m]));
  return [...all.values()].sort((a, b) => a.id - b.id);
}

const TOGETHER_MS = 5 * 60_000;
/** The next words of the same person in the same place: no need to repeat the name. */
export const goesOn = (before: ChatMessage | undefined, m: ChatMessage) =>
  !!before &&
  before.name === m.name &&
  before.source === m.source &&
  Date.parse(m.at) - Date.parse(before.at) < TOGETHER_MS;
