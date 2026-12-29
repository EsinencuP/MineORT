import { isEnabled } from "../flags";

/**
 * What a page may never do: be framed (clickjacking), run plugins, change its <base>. Telegram Web
 * shows the Mini App in a frame, so its page may frame the site when the app is on; nobody may ever
 * frame the admin pages. Next.js replaces the policy of next.config.ts with the one of src/proxy.ts,
 * so both take this text.
 */
export const basePolicy = (path = "/") =>
  `base-uri 'self'; object-src 'none'; frame-ancestors ${framedBy(path)}`;

export function framedBy(path: string) {
  const admin = path === "/admin" || path.startsWith("/admin/");
  return isEnabled("ff_telegram_miniapp") && !admin
    ? "https://web.telegram.org"
    : "'none'";
}
