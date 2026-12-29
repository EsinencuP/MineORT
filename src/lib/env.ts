/**
 * What the site needs from its environment. Free of "server-only" and of imports, because the
 * build script (scripts/check-env.ts) reads it as well. Only names are ever reported, never values.
 */
type Env = Record<string, string | undefined>;

const TEST_LABELS = new Set(["staging", "preview", "dev", "test", "localhost"]);

/**
 * True for an address that is clearly not the real site: localhost or a name with a separate
 * "staging", "preview", "dev" or "test" part (mineort-staging.vercel.app, dev.example.org).
 * The top-level domain does not count: example.dev is a real address.
 */
export function isTestHost(url: string | undefined): boolean {
  let host: string;
  try {
    host = new URL(url ?? "").hostname.toLowerCase();
  } catch {
    return false;
  }
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]")
    return true;
  const labels = host.split(".");
  if (labels.length > 1 && labels.at(-1) !== "localhost") labels.pop();
  return labels
    .flatMap((label) => label.split("-"))
    .some((part) => TEST_LABELS.has(part));
}

const on = (env: Env, name: string) =>
  ["true", "1", "on"].includes(env[name]?.trim().toLowerCase() ?? "");
const atLeast = (length: number) => (v: string) => v.length >= length;
const isUrl = (v: string) => URL.canParse(v);

type Rule = {
  name: string;
  valid?: (value: string) => boolean;
  /** Needed only when this feature is on. */
  when?: (env: Env) => boolean;
};

const bot = (env: Env) =>
  on(env, "FF_COMMUNITY_NOTIFICATIONS") || on(env, "FF_TELEGRAM_MINIAPP");
export const ENV_RULES: Rule[] = [
  { name: "NEXT_PUBLIC_SUPABASE_URL", valid: isUrl },
  { name: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" },
  { name: "SUPABASE_SERVICE_ROLE_KEY" },
  { name: "APP_URL", valid: isUrl },
  { name: "TELEGRAM_BOT_ID", valid: (v) => /^\d+$/.test(v) },
  { name: "TELEGRAM_CLIENT_SECRET" },
  { name: "TOMBSTONE_HMAC_KEY", valid: atLeast(32) },
  { name: "CRON_SECRET", valid: atLeast(24) },
  {
    name: "BRIDGE_KEK",
    valid: (v) => Buffer.from(v, "base64").length === 32,
  },
  { name: "BRIDGE_ED25519_PRIVATE_KEY" },
  { name: "TELEGRAM_BOT_TOKEN", when: bot },
  { name: "TELEGRAM_BOT_USERNAME", when: bot },
  { name: "TELEGRAM_WEBHOOK_SECRET", valid: atLeast(24), when: bot },
  {
    name: "TELEGRAM_GROUP_ID",
    valid: (v) => /^(-\d+|@\w{5,})$/.test(v),
    when: (env) => !!env.TELEGRAM_GROUP_ID?.trim(),
  },
  { name: "SUPABASE_JWT_SECRET", when: (env) => on(env, "FF_P1C_ATLAS") },
];

export type EnvReport = {
  /** production refuses to build with any problem; elsewhere they are only printed. */
  production: boolean;
  problems: string[];
};

export function checkEnv(env: Env = process.env): EnvReport {
  const problems: string[] = [];
  const stage = env.APP_ENV;
  const production = stage === "production";
  if (stage && !["local", "staging", "preview", "production"].includes(stage))
    problems.push("APP_ENV: expected local, staging, preview or production");
  if (!stage && env.VERCEL)
    problems.push("APP_ENV: not set, the site cannot tell staging from prod");
  for (const { name, valid, when } of ENV_RULES) {
    if (when && !when(env)) continue;
    const value = env[name]?.trim();
    if (!value) problems.push(`${name}: not set`);
    else if (valid && !valid(value)) problems.push(`${name}: wrong format`);
  }
  if (production) {
    if (on(env, "TEST_LOGIN_ENABLED"))
      problems.push("TEST_LOGIN_ENABLED: must not be on in production");
    if (env.APP_URL && !env.APP_URL.startsWith("https://"))
      problems.push("APP_URL: production needs https");
  } else if (
    on(env, "TEST_LOGIN_ENABLED") &&
    env.APP_URL &&
    !isTestHost(env.APP_URL)
  ) {
    problems.push(
      "TEST_LOGIN_ENABLED: ignored, APP_URL does not look like a test address",
    );
  }
  return { production, problems };
}
