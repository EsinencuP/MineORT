import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Sign-in from the Mini App. Telegram gives the page a line of data signed with the token of the
 * bot (https://core.telegram.org/bots/webapps, "Validating data received via the Mini App"), so a
 * line with a right signature proves who opened the app.
 */
export type MiniAppUser = {
  telegramId: string;
  username: string | null;
  name: string | null;
};

/** The line is made when the app is opened; an old one may have been copied from somewhere. */
export const INIT_DATA_TTL_MS = 60 * 60 * 1000;

const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : null;

export function checkInitData(
  initData: string,
  botToken: string,
  now = Date.now(),
): MiniAppUser | null {
  if (!botToken || !initData || initData.length > 8192) return null;
  const params = new URLSearchParams(initData);
  const given = params.get("hash");
  if (!given || !/^[0-9a-f]{64}$/.test(given)) return null;
  // a repeated name would be read one way here and another way below
  if (new Set(params.keys()).size !== params.size) return null;
  const line = [...params]
    .filter(([key]) => key !== "hash")
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join("\n");
  const key = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", key).update(line).digest();
  if (!timingSafeEqual(expected, Buffer.from(given, "hex"))) return null;

  const signedAt = Number(params.get("auth_date")) * 1000;
  if (!(signedAt <= now + 60_000 && now - signedAt <= INIT_DATA_TTL_MS))
    return null;
  try {
    const user = JSON.parse(params.get("user") ?? "null");
    if (!Number.isSafeInteger(user?.id) || user.id <= 0 || user.is_bot)
      return null;
    const name = [text(user.first_name), text(user.last_name)]
      .filter(Boolean)
      .join(" ");
    return {
      telegramId: String(user.id),
      username: text(user.username),
      name: name || null,
    };
  } catch {
    return null;
  }
}
