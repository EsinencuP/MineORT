// Tells Telegram where to send bot messages, or shows the current state.
//   npm run webhook -- status
//   npm run webhook -- set
// Reads APP_URL, TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET from .env.local. Prints no secrets.
export {};

const { APP_URL, TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET } = process.env;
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
  console.log("Webhook registered.");
}
const info = await call("getWebhookInfo");
console.log({
  url: info.url || "(not set)",
  waiting: info.pending_update_count,
  lastError: info.last_error_message ?? null,
});
