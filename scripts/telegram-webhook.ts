// Tells Telegram where to send bot messages and what stands in the menu of the bot, or shows the
// current state.
//   npm run webhook -- status
//   npm run webhook -- set
// Reads APP_URL, TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and FF_TELEGRAM_MINIAPP from .env.local.
// Prints no secrets.
import { BOT_COMMANDS } from "../src/lib/community/bot-menu.ts";

const {
  APP_URL,
  TELEGRAM_BOT_TOKEN,
  TELEGRAM_WEBHOOK_SECRET,
  FF_TELEGRAM_MINIAPP,
} = process.env;
const action = process.argv[2] ?? "status";
if (!TELEGRAM_BOT_TOKEN || !["status", "set"].includes(action)) {
  console.error(
    "Usage: npm run webhook -- status|set (needs TELEGRAM_BOT_TOKEN)",
  );
  process.exit(1);
}

async function call(method: string, body: object = {}) {
  const res = await fetch(
    `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    },
  );
  const out = (await res.json()) as {
    ok: boolean;
    description?: string;
    result: Record<string, unknown>;
  };
  if (!out.ok) throw new Error(`${method}: ${out.description}`);
  return out.result;
}

if (action === "set") {
  if (!APP_URL?.startsWith("https://"))
    throw new Error("APP_URL must be the public https address");
  if (!/^[A-Za-z0-9_-]{24,256}$/.test(TELEGRAM_WEBHOOK_SECRET ?? ""))
    throw new Error(
      "TELEGRAM_WEBHOOK_SECRET: 24 to 256 letters, digits, _ and - are allowed",
    );
  await call("setWebhook", {
    url: new URL("/api/telegram/webhook", APP_URL).href,
    secret_token: TELEGRAM_WEBHOOK_SECRET,
    allowed_updates: ["message", "callback_query", "my_chat_member"],
  });
  await call("setMyCommands", {
    commands: BOT_COMMANDS,
    scope: { type: "all_private_chats" },
  });
  const miniApp = /^(true|1|on)$/i.test(FF_TELEGRAM_MINIAPP?.trim() ?? "");
  // the button on the left of the message field: the Mini App, or the list of commands without it
  await call("setChatMenuButton", {
    menu_button: miniApp
      ? {
          type: "web_app",
          text: "MineOrt",
          web_app: { url: new URL("/tg", APP_URL).href },
        }
      : { type: "commands" },
  });
  console.log(
    `Webhook, ${BOT_COMMANDS.length} commands and the menu button (${miniApp ? "Mini App" : "commands"}) registered.`,
  );
}
const info = await call("getWebhookInfo");
console.log({
  url: info.url || "(not set)",
  waiting: info.pending_update_count,
  lastError: info.last_error_message ?? null,
});
