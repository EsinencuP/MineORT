import { describe, expect, it } from "vitest";
import { checkEnv, isTestHost } from "./env";

const full = {
  APP_ENV: "production",
  APP_URL: "https://mineort.example",
  NEXT_PUBLIC_SUPABASE_URL: "https://db.example",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pk",
  SUPABASE_SERVICE_ROLE_KEY: "sk",
  TELEGRAM_BOT_ID: "123",
  TELEGRAM_CLIENT_SECRET: "cs",
  TOMBSTONE_HMAC_KEY: "t".repeat(32),
  CRON_SECRET: "c".repeat(24),
  BRIDGE_KEK: Buffer.alloc(32).toString("base64"),
  BRIDGE_ED25519_PRIVATE_KEY: "key",
};

describe("environment check", () => {
  it("accepts a complete production environment", () => {
    expect(checkEnv(full)).toEqual({ production: true, problems: [] });
  });

  it("names what is missing or malformed, and never prints a value", () => {
    const { problems } = checkEnv({
      ...full,
      CRON_SECRET: "short-secret",
      BRIDGE_KEK: "bm90LTMyLWJ5dGVz",
      APP_URL: "http://mineort.example",
      SUPABASE_SERVICE_ROLE_KEY: " ",
    });
    expect(problems).toEqual([
      "SUPABASE_SERVICE_ROLE_KEY: not set",
      "CRON_SECRET: wrong format",
      "BRIDGE_KEK: wrong format",
      "APP_URL: production needs https",
    ]);
    expect(problems.join()).not.toContain("short-secret");
  });

  it("asks for a feature's variables only when the feature is on", () => {
    expect(checkEnv({ ...full, FF_P1C_ATLAS: "true" }).problems).toEqual([
      "SUPABASE_JWT_SECRET: not set",
    ]);
    expect(
      checkEnv({ ...full, FF_COMMUNITY_NOTIFICATIONS: "1" }).problems,
    ).toHaveLength(3);
  });

  it("reports the test login wherever it could reach real players", () => {
    const flag = { TEST_LOGIN_ENABLED: "true" };
    expect(checkEnv({ ...full, ...flag }).problems).toHaveLength(1);
    expect(
      checkEnv({ ...full, ...flag, APP_ENV: "staging" }).problems,
    ).toHaveLength(1);
    expect(
      checkEnv({
        ...full,
        ...flag,
        APP_ENV: "staging",
        APP_URL: "https://mineort-staging.vercel.app",
      }).problems,
    ).toEqual([]);
  });

  it("tells a test address from a real one", () => {
    for (const url of [
      "http://localhost:3200",
      "http://app.localhost:3000",
      "http://127.0.0.1:3000",
      "https://mineort-staging.vercel.app",
      "https://dev.example.org",
    ])
      expect(isTestHost(url), url).toBe(true);
    for (const url of [
      "https://mineort.example",
      "https://mineort.vercel.app",
      "https://example.dev",
      "https://contest.example.org",
      "https://stagingexample.org",
      "",
      undefined,
    ])
      expect(isTestHost(url), String(url)).toBe(false);
  });
});
